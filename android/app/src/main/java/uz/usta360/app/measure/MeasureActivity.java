package uz.usta360.app.measure;

import android.Manifest;
import androidx.appcompat.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.opengl.GLSurfaceView;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.google.ar.core.ArCoreApk;
import com.google.ar.core.Config;
import com.google.ar.core.Session;
import com.google.ar.core.exceptions.CameraNotAvailableException;
import com.google.ar.core.exceptions.UnavailableApkTooOldException;
import com.google.ar.core.exceptions.UnavailableArcoreNotInstalledException;
import com.google.ar.core.exceptions.UnavailableDeviceNotCompatibleException;
import com.google.ar.core.exceptions.UnavailableSdkTooOldException;
import com.google.ar.core.exceptions.UnavailableUserDeclinedInstallationException;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import uz.usta360.app.R;

/**
 * Full-screen ARCore measuring (Aqlli metr). Started by {@link UstaMeasurePlugin}; returns
 * {@link #EXTRA_RESULT} (JSON) + optional {@link #EXTRA_SNAPSHOT} (JPEG path in the cache), or
 * RESULT_CANCELED with an optional {@link #EXTRA_ERROR} code.
 */
public class MeasureActivity extends AppCompatActivity implements MeasureRenderer.Listener {

    static final String EXTRA_OPTIONS = "options";
    static final String EXTRA_RESULT = "result";
    static final String EXTRA_SNAPSHOT = "snapshot";
    static final String EXTRA_ERROR = "error";

    private static final int SNAPSHOT_MAX_WIDTH = 1080;
    private static final int SNAPSHOT_JPEG_QUALITY = 82;

    private final Handler main = new Handler(Looper.getMainLooper());
    private MeasureOptions options;
    private MeasureRenderer renderer;
    private GLSurfaceView glView;
    private MeasureOverlayView overlay;
    private TextView statusView;
    private TextView instructionView;
    private TextView totalView;
    private TextView accuracyView;
    private ImageButton addButton;
    private ImageButton undoButton;
    private Button doneButton;
    private Button stepButton;
    private Session session;
    private boolean installRequested;
    private boolean closing;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        options = MeasureOptions.parse(getIntent().getStringExtra(EXTRA_OPTIONS));
        setContentView(R.layout.activity_measure);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setupEdgeToEdge();
        bindViews();
        renderer = new MeasureRenderer(options, this);
        glView.setPreserveEGLContextOnPause(true);
        glView.setEGLContextClientVersion(2);
        glView.setEGLConfigChooser(8, 8, 8, 8, 16, 0);
        glView.setRenderer(renderer);
        glView.setRenderMode(GLSurfaceView.RENDERMODE_CONTINUOUSLY);
        glView.setWillNotDraw(false);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                confirmClose();
            }
        });
    }

    private void setupEdgeToEdge() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setAppearanceLightStatusBars(false);
        bars.setAppearanceLightNavigationBars(false);
        View top = findViewById(R.id.measure_top);
        View panel = findViewById(R.id.measure_panel);
        int topPad = top.getPaddingTop();
        int panelPad = panel.getPaddingBottom();
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.measure_root), (v, insets) -> {
            Insets sys = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            top.setPadding(top.getPaddingLeft(), topPad + sys.top, top.getPaddingRight(), top.getPaddingBottom());
            panel.setPadding(panel.getPaddingLeft(), panel.getPaddingTop(), panel.getPaddingRight(), panelPad + sys.bottom);
            return insets;
        });
    }

    private void bindViews() {
        glView = findViewById(R.id.measure_gl);
        overlay = findViewById(R.id.measure_overlay);
        statusView = findViewById(R.id.measure_status);
        instructionView = findViewById(R.id.measure_instruction);
        totalView = findViewById(R.id.measure_total);
        accuracyView = findViewById(R.id.measure_accuracy);
        addButton = findViewById(R.id.measure_add);
        undoButton = findViewById(R.id.measure_undo);
        doneButton = findViewById(R.id.measure_done);
        stepButton = findViewById(R.id.measure_step);
        ImageButton closeButton = findViewById(R.id.measure_close);
        ImageButton clearButton = findViewById(R.id.measure_clear);

        ((TextView) findViewById(R.id.measure_title)).setText(options.label("title", "Smart meter"));
        doneButton.setText(options.label("action.done", "Done"));
        stepButton.setText(options.label("action.step", "Height"));
        closeButton.setContentDescription(options.label("action.close", "Close"));
        undoButton.setContentDescription(options.label("action.undo", "Undo"));
        clearButton.setContentDescription(options.label("action.clear", "Clear"));
        addButton.setContentDescription(options.label("action.add", "Add point"));
        statusView.setVisibility(View.GONE);
        applyUi(new UiState(null, options.label("track.initializing", "Move the phone slowly to start"), null, null, false, false, false, false));

        closeButton.setOnClickListener(v -> confirmClose());
        addButton.setOnClickListener(v -> glView.queueEvent(renderer::requestAdd));
        undoButton.setOnClickListener(v -> {
            tick(v);
            glView.queueEvent(renderer::undo);
        });
        clearButton.setOnClickListener(v -> {
            tick(v);
            glView.queueEvent(renderer::clear);
        });
        stepButton.setOnClickListener(v -> {
            tick(v);
            glView.queueEvent(renderer::startHeightPhase);
        });
        doneButton.setOnClickListener(v -> {
            tick(v);
            doneButton.setEnabled(false);
            glView.queueEvent(renderer::requestFinish);
        });
    }

    private void tick(View v) {
        if (options.haptics) v.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (closing) return;
        if (session == null && !createSession()) return;
        try {
            session.resume();
        } catch (CameraNotAvailableException e) {
            finishWithError("camera_unavailable");
            return;
        }
        renderer.setDisplayRotation(displayRotation());
        glView.onResume();
    }

    /** Returns false when the activity is waiting for the ARCore install flow or is finishing with an error. */
    private boolean createSession() {
        try {
            if (ArCoreApk.getInstance().requestInstall(this, !installRequested) == ArCoreApk.InstallStatus.INSTALL_REQUESTED) {
                installRequested = true;
                return false; // Play Store flow is showing; onResume runs again afterwards
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
                finishWithError("permission_denied");
                return false;
            }
            session = new Session(this);
            session.configure(buildConfig(session));
            renderer.setSession(session, displayRotation());
            return true;
        } catch (UnavailableUserDeclinedInstallationException e) {
            finishWithError("install_declined");
        } catch (UnavailableArcoreNotInstalledException | UnavailableApkTooOldException e) {
            finishWithError("needs_install");
        } catch (UnavailableDeviceNotCompatibleException | UnavailableSdkTooOldException e) {
            finishWithError("unsupported");
        } catch (Exception e) {
            finishWithError("session_failed");
        }
        return false;
    }

    private static Config buildConfig(Session s) {
        Config config = new Config(s);
        config.setPlaneFindingMode(Config.PlaneFindingMode.HORIZONTAL_AND_VERTICAL);
        config.setUpdateMode(Config.UpdateMode.LATEST_CAMERA_IMAGE);
        config.setFocusMode(Config.FocusMode.AUTO);
        // Depth lets points land on surfaces that are not (yet) detected planes; only where the phone supports it
        if (s.isDepthModeSupported(Config.DepthMode.AUTOMATIC)) config.setDepthMode(Config.DepthMode.AUTOMATIC);
        return config;
    }

    @SuppressWarnings("deprecation")
    private int displayRotation() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && getDisplay() != null) return getDisplay().getRotation();
        return getWindowManager().getDefaultDisplay().getRotation();
    }

    @Override
    protected void onPause() {
        super.onPause();
        glView.onPause();
        if (session != null) session.pause();
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (session != null) {
            session.close();
            session = null;
        }
        super.onDestroy();
    }

    // ---- MeasureRenderer.Listener (GL thread) ----

    @Override
    public void onOverlay(OverlayFrame frame) {
        overlay.post(() -> overlay.setFrame(frame));
    }

    @Override
    public void onUiState(UiState state) {
        main.post(() -> applyUi(state));
    }

    @Override
    public void onPointAdded() {
        main.post(() -> tick(addButton));
    }

    @Override
    public void onSessionError(String code) {
        main.post(() -> finishWithError(code));
    }

    @Override
    public void onFinished(String resultJson, Bitmap snapshot, OverlayFrame finalOverlay) {
        main.post(() -> {
            String path = snapshot != null ? saveSnapshot(snapshot, finalOverlay) : null;
            Intent data = new Intent().putExtra(EXTRA_RESULT, resultJson);
            if (path != null) data.putExtra(EXTRA_SNAPSHOT, path);
            closing = true;
            setResult(RESULT_OK, data);
            finish();
        });
    }

    // ---- UI thread helpers ----

    private void applyUi(UiState s) {
        statusView.setVisibility(s.status == null ? View.GONE : View.VISIBLE);
        statusView.setText(s.status);
        instructionView.setText(s.instruction);
        totalView.setVisibility(s.total == null ? View.GONE : View.VISIBLE);
        totalView.setText(s.total);
        accuracyView.setVisibility(s.accuracy == null ? View.GONE : View.VISIBLE);
        accuracyView.setText(s.accuracy);
        addButton.setEnabled(s.canAdd);
        addButton.setAlpha(s.canAdd ? 1f : 0.5f);
        undoButton.setEnabled(s.canUndo);
        undoButton.setAlpha(s.canUndo ? 1f : 0.4f);
        if (!closing) doneButton.setEnabled(s.canFinish);
        stepButton.setVisibility(s.showStep ? View.VISIBLE : View.GONE);
    }

    /** Burns the final overlay into the camera image, downsizes and writes a JPEG into the cache. */
    private String saveSnapshot(Bitmap camera, OverlayFrame finalOverlay) {
        Bitmap scaled = null;
        try {
            Bitmap composed = camera.copy(Bitmap.Config.ARGB_8888, true);
            camera.recycle();
            if (finalOverlay != null) overlay.drawFrame(new Canvas(composed), finalOverlay);
            scaled = composed;
            if (composed.getWidth() > SNAPSHOT_MAX_WIDTH) {
                int h = Math.round(composed.getHeight() * (SNAPSHOT_MAX_WIDTH / (float) composed.getWidth()));
                scaled = Bitmap.createScaledBitmap(composed, SNAPSHOT_MAX_WIDTH, h, true);
                composed.recycle();
            }
            File dir = new File(getCacheDir(), "measure");
            if (!dir.isDirectory() && !dir.mkdirs()) return null;
            File file = new File(dir, "snapshot-" + System.currentTimeMillis() + ".jpg");
            try (FileOutputStream out = new FileOutputStream(file)) {
                if (!scaled.compress(Bitmap.CompressFormat.JPEG, SNAPSHOT_JPEG_QUALITY, out)) return null;
            }
            return file.getAbsolutePath();
        } catch (IOException | OutOfMemoryError | RuntimeException e) {
            return null; // the measurement is still returned, only without a photo
        } finally {
            if (scaled != null) scaled.recycle();
        }
    }

    private void confirmClose() {
        if (!renderer.hasPoints()) {
            cancel();
            return;
        }
        new AlertDialog.Builder(this)
            .setTitle(options.label("discard.title", "Discard this measurement?"))
            .setMessage(options.label("discard.message", "The points you placed will be lost."))
            .setPositiveButton(options.label("discard.confirm", "Discard"), (d, w) -> cancel())
            .setNegativeButton(options.label("discard.keep", "Keep measuring"), null)
            .show();
    }

    private void cancel() {
        closing = true;
        setResult(RESULT_CANCELED);
        finish();
    }

    private void finishWithError(String code) {
        if (closing) return;
        closing = true;
        setResult(RESULT_CANCELED, new Intent().putExtra(EXTRA_ERROR, code));
        finish();
    }
}
