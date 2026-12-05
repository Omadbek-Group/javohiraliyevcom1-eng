package uz.usta360.app.measure;

/**
 * Projects world points (meters) to screen pixels with a column-major view-projection matrix (OpenGL layout).
 * Pure Java so it runs in JVM unit tests (android.opengl.Matrix is not available there).
 */
final class ScreenProjector {

    /** Points closer than this clip-space w are treated as behind the camera. */
    private static final float MIN_W = 0.01f;

    private final float[] viewProj = new float[16];
    private int width;
    private int height;

    /** out = a * b (both column-major 4x4). */
    static void multiply(float[] out, float[] a, float[] b) {
        for (int col = 0; col < 4; col++) {
            for (int row = 0; row < 4; row++) {
                float sum = 0;
                for (int k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
                out[col * 4 + row] = sum;
            }
        }
    }

    void update(float[] projection, float[] view, int widthPx, int heightPx) {
        multiply(viewProj, projection, view);
        width = widthPx;
        height = heightPx;
    }

    /** Homogeneous clip coordinates (x, y, z, w). */
    float[] toClip(float[] p) {
        float[] c = new float[4];
        for (int row = 0; row < 4; row++) {
            c[row] = viewProj[row] * p[0] + viewProj[4 + row] * p[1] + viewProj[8 + row] * p[2] + viewProj[12 + row];
        }
        return c;
    }

    /** Screen pixel (x, y) of a world point, or null when it is behind the camera. */
    float[] project(float[] world) {
        float[] c = toClip(world);
        return c[3] < MIN_W ? null : toScreen(c);
    }

    /**
     * Screen segment {ax, ay, bx, by} of a world segment, clipped against the camera's near side
     * so a line to a point behind the user still draws correctly. Null when fully behind.
     */
    float[] projectSegment(float[] a, float[] b) {
        float[] ca = toClip(a);
        float[] cb = toClip(b);
        boolean aIn = ca[3] >= MIN_W;
        boolean bIn = cb[3] >= MIN_W;
        if (!aIn && !bIn) return null;
        if (!aIn) ca = clipTowards(ca, cb);
        if (!bIn) cb = clipTowards(cb, ca);
        float[] sa = toScreen(ca);
        float[] sb = toScreen(cb);
        return new float[] { sa[0], sa[1], sb[0], sb[1] };
    }

    /** Moves the hidden clip point along the segment until w == MIN_W (linear in clip space). */
    private static float[] clipTowards(float[] hidden, float[] visible) {
        float t = (MIN_W - hidden[3]) / (visible[3] - hidden[3]);
        float[] r = new float[4];
        for (int i = 0; i < 4; i++) r[i] = hidden[i] + t * (visible[i] - hidden[i]);
        return r;
    }

    private float[] toScreen(float[] c) {
        float nx = c[0] / c[3];
        float ny = c[1] / c[3];
        return new float[] { (nx + 1f) * 0.5f * width, (1f - ny) * 0.5f * height };
    }
}
