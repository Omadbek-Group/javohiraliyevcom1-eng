package uz.usta360.app.measure;

import android.graphics.Bitmap;
import android.opengl.GLES20;
import android.opengl.GLSurfaceView;
import com.google.ar.core.Anchor;
import com.google.ar.core.Camera;
import com.google.ar.core.Frame;
import com.google.ar.core.Plane;
import com.google.ar.core.Pose;
import com.google.ar.core.Session;
import com.google.ar.core.TrackingState;
import com.google.ar.core.exceptions.CameraNotAvailableException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/**
 * GL thread: updates the ARCore session, draws the camera + planes, hit-tests the screen center
 * and owns the {@link MeasureController}. User actions arrive through {@link GLSurfaceView#queueEvent}.
 */
final class MeasureRenderer implements GLSurfaceView.Renderer {

    interface Listener {
        void onOverlay(OverlayFrame frame);
        void onUiState(UiState state);
        void onPointAdded();
        /** Result JSON + snapshot (may be null) with the final overlay to burn in. */
        void onFinished(String resultJson, Bitmap snapshot, OverlayFrame overlay);
        void onSessionError(String code);
    }

    private static final float NEAR = 0.05f;
    private static final float FAR = 100f;

    private final MeasureOptions options;
    private final MeasureController controller;
    private final MeasureTexts texts;
    private final Listener listener;
    private final BackgroundRenderer background = new BackgroundRenderer();
    private final PlaneRenderer planes = new PlaneRenderer();
    private final ScreenProjector projector = new ScreenProjector();
    private final List<Anchor> anchors = new ArrayList<>();
    private final float[] projection = new float[16];
    private final float[] view = new float[16];

    private volatile Session session;
    private volatile int displayRotation;
    private boolean textureBound;
    private boolean geometryDirty = true;
    private int width;
    private int height;
    private UiState lastUi;
    /** Mirrors controller.size() for the UI thread (back-press confirmation). */
    private volatile int pointCount;

    // Set by queued UI actions, consumed in the next onDrawFrame (needs that frame's hit test).
    private boolean pendingAdd;
    private boolean pendingFinish;
    private boolean finished;

    MeasureRenderer(MeasureOptions options, Listener listener) {
        this.options = options;
        this.listener = listener;
        this.controller = new MeasureController(options.mode, options.maxPoints, options.fixedCount());
        this.texts = new MeasureTexts(options);
    }

    void setSession(Session s, int rotation) {
        session = s;
        displayRotation = rotation;
        textureBound = false;
        geometryDirty = true;
    }

    void setDisplayRotation(int rotation) {
        if (rotation != displayRotation) {
            displayRotation = rotation;
            geometryDirty = true;
        }
    }

    // ---- actions (call through glSurfaceView.queueEvent) ----

    void requestAdd() {
        pendingAdd = true;
    }

    void undo() {
        int before = controller.size();
        if (controller.undo() && controller.size() < before && !anchors.isEmpty()) {
            anchors.remove(anchors.size() - 1).detach();
        }
    }

    void clear() {
        controller.clear();
        for (Anchor a : anchors) a.detach();
        anchors.clear();
    }

    void startHeightPhase() {
        controller.startHeightPhase();
    }

    void requestFinish() {
        if (controller.canFinish()) pendingFinish = true;
    }

    boolean hasPoints() {
        return pointCount > 0;
    }

    // ---- GLSurfaceView.Renderer ----

    @Override
    public void onSurfaceCreated(GL10 gl, EGLConfig config) {
        GLES20.glClearColor(0f, 0f, 0f, 1f);
        background.create();
        planes.create();
        textureBound = false;
    }

    @Override
    public void onSurfaceChanged(GL10 gl, int w, int h) {
        GLES20.glViewport(0, 0, w, h);
        width = w;
        height = h;
        geometryDirty = true;
    }

    @Override
    public void onDrawFrame(GL10 gl) {
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT | GLES20.GL_DEPTH_BUFFER_BIT);
        Session s = session;
        if (s == null || finished || width == 0) return;
        if (!textureBound) {
            s.setCameraTextureName(background.getTextureId());
            textureBound = true;
        }
        if (geometryDirty) {
            s.setDisplayGeometry(displayRotation, width, height);
            geometryDirty = false;
        }
        Frame frame;
        try {
            frame = s.update();
        } catch (CameraNotAvailableException e) {
            listener.onSessionError("camera_unavailable");
            return;
        } catch (RuntimeException e) {
            // SessionPausedException etc. while the activity is going away: skip this frame
            return;
        }
        background.draw(frame);
        Camera camera = frame.getCamera();
        if (camera.getTrackingState() != TrackingState.TRACKING) {
            pendingAdd = false;
            publish(MeasureTexts.Aim.NOT_TRACKING, texts.trackingMessage(camera.getTrackingFailureReason()), null);
            if (pendingFinish) finish(null);
            return;
        }
        camera.getProjectionMatrix(projection, 0, NEAR, FAR);
        camera.getViewMatrix(view, 0);
        projector.update(projection, view, width, height);
        if (pendingFinish) {
            refreshAnchors();
            finish(readPixels());
            return;
        }
        Collection<Plane> allPlanes = s.getAllTrackables(Plane.class);
        planes.draw(allPlanes, view, projection);
        refreshAnchors();

        Pose cameraPose = camera.getPose();
        Candidate candidate = findCandidate(frame, cameraPose);
        if (pendingAdd) {
            pendingAdd = false;
            addPoint(s, candidate);
        }
        MeasureTexts.Aim aim = candidate != null ? MeasureTexts.Aim.READY : (hasTrackedPlane(allPlanes) ? MeasureTexts.Aim.NO_SURFACE : MeasureTexts.Aim.SEARCHING);
        publish(aim, null, candidate);
    }

    // ---- internals ----

    /** A point the "+" button would add right now. */
    private static final class Candidate {
        final float[] position;
        final double error;
        final SurfaceHit hit;

        Candidate(float[] position, double error, SurfaceHit hit) {
            this.position = position;
            this.error = error;
            this.hit = hit;
        }
    }

    private Candidate findCandidate(Frame frame, Pose cameraPose) {
        float[] camPos = cameraPose.getTranslation();
        if (controller.needsVerticalPoint()) {
            float[] z = cameraPose.getZAxis();
            float[] dir = { -z[0], -z[1], -z[2] }; // the camera looks down -Z
            float[] top = MeasureGeometry.verticalPoint(controller.verticalBase(), camPos, dir);
            if (top == null) return null;
            return new Candidate(top, MeasureGeometry.pointError(MeasureGeometry.distance(camPos, top), false), null);
        }
        SurfaceHit hit = SurfaceHit.find(frame, width / 2f, height / 2f, cameraPose);
        if (hit == null) return null;
        return new Candidate(hit.position, MeasureGeometry.pointError(hit.cameraDistance, hit.onPlane), hit);
    }

    private void addPoint(Session s, Candidate c) {
        if (c == null || !controller.canAdd()) return;
        Anchor anchor;
        try {
            anchor = c.hit != null ? c.hit.hit.createAnchor() : s.createAnchor(new Pose(c.position, new float[] { 0f, 0f, 0f, 1f }));
        } catch (RuntimeException e) {
            return; // anchor limit or tracking lost between frames: the user simply taps again
        }
        if (controller.add(c.position, c.error)) {
            anchors.add(anchor);
            listener.onPointAdded();
        } else {
            anchor.detach();
        }
    }

    /** ARCore keeps refining anchors; use their latest poses while they are tracked. */
    private void refreshAnchors() {
        for (int i = 0; i < anchors.size(); i++) {
            Anchor a = anchors.get(i);
            if (a.getTrackingState() == TrackingState.TRACKING) controller.updatePosition(i, a.getPose().getTranslation());
        }
    }

    private static boolean hasTrackedPlane(Collection<Plane> planes) {
        for (Plane p : planes) {
            if (p.getTrackingState() == TrackingState.TRACKING && p.getSubsumedBy() == null) return true;
        }
        return false;
    }

    private void publish(MeasureTexts.Aim aim, String trackingText, Candidate candidate) {
        pointCount = controller.size();
        boolean tracking = aim != MeasureTexts.Aim.NOT_TRACKING;
        listener.onOverlay(tracking ? buildOverlay(candidate, true) : reticleOnly());
        UiState ui = texts.build(controller, aim, trackingText);
        if (!ui.equals(lastUi)) {
            lastUi = ui;
            listener.onUiState(ui);
        }
    }

    private OverlayFrame reticleOnly() {
        OverlayFrame f = new OverlayFrame();
        f.reticleX = width / 2f;
        f.reticleY = height / 2f;
        return f;
    }

    private OverlayFrame buildOverlay(Candidate candidate, boolean live) {
        OverlayFrame f = reticleOnly();
        f.reticleActive = candidate != null && controller.canAdd();
        f.showReticle = live;
        List<float[]> pts = controller.points();
        MeasureController.Summary s = controller.summarize();
        for (int i = 0; i < s.segments.size(); i++) {
            int[] seg = s.segments.get(i);
            float[] line = projector.projectSegment(pts.get(seg[0]), pts.get(seg[1]));
            if (line != null) f.lines.add(new OverlayFrame.Line(line[0], line[1], line[2], line[3], options.formatLength(s.segmentLengths[i]), false));
        }
        int from = controller.previewFrom();
        if (live && candidate != null && from >= 0 && controller.canAdd()) {
            float[] line = projector.projectSegment(pts.get(from), candidate.position);
            if (line != null) {
                String label = options.formatLength(MeasureGeometry.distance(pts.get(from), candidate.position));
                f.lines.add(new OverlayFrame.Line(line[0], line[1], line[2], line[3], label, true));
            }
        }
        for (float[] p : pts) {
            float[] sp = projector.project(p);
            if (sp != null) f.dots.add(sp);
        }
        f.polygon = projectPolygon(controller.polygon());
        return f;
    }

    private float[] projectPolygon(List<float[]> polygon) {
        if (polygon.size() < 3) return null;
        float[] out = new float[polygon.size() * 2];
        for (int i = 0; i < polygon.size(); i++) {
            float[] sp = projector.project(polygon.get(i));
            if (sp == null) return null; // a corner behind the camera: skip the fill, lines still draw
            out[i * 2] = sp[0];
            out[i * 2 + 1] = sp[1];
        }
        return out;
    }

    private void finish(Bitmap snapshot) {
        pendingFinish = false;
        finished = true;
        String json = MeasureResult.toJson(options.mode, controller);
        OverlayFrame overlay = snapshot != null ? buildOverlay(null, false) : null;
        listener.onFinished(json, snapshot, overlay);
    }

    /** Reads the camera image just drawn (before planes/overlay) into a top-down bitmap. */
    private Bitmap readPixels() {
        try {
            ByteBuffer buf = ByteBuffer.allocateDirect(width * height * 4).order(ByteOrder.nativeOrder());
            GLES20.glReadPixels(0, 0, width, height, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, buf);
            Bitmap raw = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
            buf.rewind();
            raw.copyPixelsFromBuffer(buf);
            android.graphics.Matrix flip = new android.graphics.Matrix();
            flip.preScale(1f, -1f);
            Bitmap upright = Bitmap.createBitmap(raw, 0, 0, width, height, flip, false);
            raw.recycle();
            return upright;
        } catch (OutOfMemoryError | RuntimeException e) {
            return null; // the measurement itself is still returned, only without a photo
        }
    }
}
