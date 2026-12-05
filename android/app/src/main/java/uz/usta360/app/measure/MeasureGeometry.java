package uz.usta360.app.measure;

import java.util.List;
import java.util.Locale;

/**
 * Pure 3D geometry for the AR measure screen (no Android/ARCore types, unit-tested on the JVM).
 * World space is ARCore's: meters, +Y up (gravity aligned).
 */
public final class MeasureGeometry {

    /** Typical ARCore placement error model: a fixed part plus a part that grows with camera distance. */
    static final double BASE_ERROR_M = 0.01;
    static final double DISTANCE_ERROR_RATIO = 0.015;
    /** Points not on a detected plane (feature/depth points) are roughly twice as noisy. */
    static final double OFF_PLANE_FACTOR = 2.0;

    private static final double EPS = 1e-6;

    private MeasureGeometry() {}

    public static double distance(float[] a, float[] b) {
        double dx = b[0] - a[0];
        double dy = b[1] - a[1];
        double dz = b[2] - a[2];
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    /** Sum of consecutive segment lengths; closed adds the last → first segment. */
    public static double pathLength(List<float[]> pts, boolean closed) {
        double sum = 0;
        for (int i = 1; i < pts.size(); i++) sum += distance(pts.get(i - 1), pts.get(i));
        if (closed && pts.size() > 2) sum += distance(pts.get(pts.size() - 1), pts.get(0));
        return sum;
    }

    /**
     * Area of a (nearly) planar 3D polygon via Newell's method: |Σ p_i × p_{i+1}| / 2.
     * Works for any plane orientation (floor, wall, ceiling); 0 for fewer than 3 points.
     */
    public static double polygonArea(List<float[]> pts) {
        int n = pts.size();
        if (n < 3) return 0;
        double nx = 0;
        double ny = 0;
        double nz = 0;
        for (int i = 0; i < n; i++) {
            float[] p = pts.get(i);
            float[] q = pts.get((i + 1) % n);
            nx += (double) p[1] * q[2] - (double) p[2] * q[1];
            ny += (double) p[2] * q[0] - (double) p[0] * q[2];
            nz += (double) p[0] * q[1] - (double) p[1] * q[0];
        }
        return Math.sqrt(nx * nx + ny * ny + nz * nz) / 2.0;
    }

    /**
     * Height measuring: intersects the camera's center ray with the vertical plane that contains {@code base}
     * and faces the camera, then snaps the hit onto the vertical line through {@code base}.
     *
     * @return the point straight above/below base, or null when the ray is parallel to / behind the plane.
     */
    public static float[] verticalPoint(float[] base, float[] rayOrigin, float[] rayDir) {
        double nx = rayOrigin[0] - base[0];
        double nz = rayOrigin[2] - base[2];
        double len = Math.sqrt(nx * nx + nz * nz);
        if (len < EPS) return null; // camera exactly above the base point: no usable plane
        nx /= len;
        nz /= len;
        double denom = rayDir[0] * nx + rayDir[2] * nz;
        if (Math.abs(denom) < EPS) return null;
        double t = ((base[0] - rayOrigin[0]) * nx + (base[2] - rayOrigin[2]) * nz) / denom;
        if (t <= 0) return null;
        double y = rayOrigin[1] + t * rayDir[1];
        return new float[] { base[0], (float) y, base[2] };
    }

    /** Estimated placement error of one point (meters) from its distance to the camera when it was placed. */
    public static double pointError(double cameraDistanceM, boolean onPlane) {
        double e = BASE_ERROR_M + DISTANCE_ERROR_RATIO * Math.max(0, cameraDistanceM);
        return onPlane ? e : e * OFF_PLANE_FACTOR;
    }

    /** Combined (root-sum-square) error of independent point errors. */
    public static double combinedError(double[] pointErrors) {
        double s = 0;
        for (double e : pointErrors) s += e * e;
        return Math.sqrt(s);
    }

    /** Length label: metric "87 sm" / "2,45 m", imperial "8.04 ft". Unit words come from resources. */
    public static String formatLength(double meters, boolean imperial, Locale locale, String unitCm, String unitM, String unitFt) {
        if (imperial) return String.format(locale, "%.2f %s", meters / 0.3048, unitFt);
        if (meters < 1) return String.format(locale, "%.0f %s", meters * 100, unitCm);
        return String.format(locale, "%.2f %s", meters, unitM);
    }

    public static String formatArea(double m2, boolean imperial, Locale locale, String unitM2, String unitFt2) {
        if (imperial) return String.format(locale, "%.1f %s", m2 / 0.09290304, unitFt2);
        return String.format(locale, "%.2f %s", m2, unitM2);
    }
}
