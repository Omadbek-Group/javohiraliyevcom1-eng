package uz.usta360.app.measure;

import com.google.ar.core.DepthPoint;
import com.google.ar.core.Frame;
import com.google.ar.core.HitResult;
import com.google.ar.core.Plane;
import com.google.ar.core.Point;
import com.google.ar.core.Pose;
import com.google.ar.core.Trackable;
import java.util.List;

/** Result of the center-reticle hit test: the best surface under the screen center, if any. */
final class SurfaceHit {

    final HitResult hit;
    final float[] position;
    final boolean onPlane;
    final double cameraDistance;

    private SurfaceHit(HitResult hit, float[] position, boolean onPlane, double cameraDistance) {
        this.hit = hit;
        this.position = position;
        this.onPlane = onPlane;
        this.cameraDistance = cameraDistance;
    }

    /**
     * Picks the first usable hit: a point inside a tracked plane polygon facing the camera, a depth point,
     * or a feature point with an estimated surface normal (in that order of ARCore's distance sorting).
     */
    static SurfaceHit find(Frame frame, float x, float y, Pose cameraPose) {
        List<HitResult> hits = frame.hitTest(x, y);
        for (HitResult hit : hits) {
            Trackable t = hit.getTrackable();
            Pose pose = hit.getHitPose();
            boolean plane = t instanceof Plane
                && ((Plane) t).isPoseInPolygon(pose)
                && distanceToPlane(pose, cameraPose) > 0;
            boolean depth = t instanceof DepthPoint;
            boolean feature = t instanceof Point && ((Point) t).getOrientationMode() == Point.OrientationMode.ESTIMATED_SURFACE_NORMAL;
            if (plane || depth || feature) {
                return new SurfaceHit(hit, pose.getTranslation(), plane, hit.getDistance());
            }
        }
        return null;
    }

    /** Signed distance of the camera from the plane through planePose (positive = camera on the plane's front side). */
    private static float distanceToPlane(Pose planePose, Pose cameraPose) {
        float[] normal = new float[3];
        planePose.getTransformedAxis(1, 1.0f, normal, 0);
        return (cameraPose.tx() - planePose.tx()) * normal[0]
            + (cameraPose.ty() - planePose.ty()) * normal[1]
            + (cameraPose.tz() - planePose.tz()) * normal[2];
    }
}
