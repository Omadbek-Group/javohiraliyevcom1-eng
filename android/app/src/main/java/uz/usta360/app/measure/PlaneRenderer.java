package uz.usta360.app.measure;

import android.opengl.GLES20;
import android.opengl.Matrix;
import com.google.ar.core.Plane;
import com.google.ar.core.TrackingState;
import java.nio.FloatBuffer;
import java.util.Collection;

/** Subtle visualization of detected planes: faint fill + thin outline, so the user sees where points can snap. */
final class PlaneRenderer {

    private static final String VERTEX =
        "uniform mat4 u_Mvp;\n"
            + "attribute vec2 a_Xz;\n"
            + "void main() { gl_Position = u_Mvp * vec4(a_Xz.x, 0.0, a_Xz.y, 1.0); }\n";

    private static final String FRAGMENT =
        "precision mediump float;\n"
            + "uniform vec4 u_Color;\n"
            + "void main() { gl_FragColor = u_Color; }\n";

    private static final float[] FILL = { 1f, 1f, 1f, 0.10f };
    private static final float[] OUTLINE = { 0.949f, 0.416f, 0.106f, 0.45f }; // brand orange

    private int program;
    private int uMvp;
    private int uColor;
    private int aXz;
    private FloatBuffer vertices = GlUtil.floatBuffer(256);
    private final float[] model = new float[16];
    private final float[] modelView = new float[16];
    private final float[] mvp = new float[16];

    void create() {
        program = GlUtil.createProgram(VERTEX, FRAGMENT);
        uMvp = GLES20.glGetUniformLocation(program, "u_Mvp");
        uColor = GLES20.glGetUniformLocation(program, "u_Color");
        aXz = GLES20.glGetAttribLocation(program, "a_Xz");
    }

    void draw(Collection<Plane> planes, float[] view, float[] projection) {
        GLES20.glEnable(GLES20.GL_BLEND);
        GLES20.glBlendFunc(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE_MINUS_SRC_ALPHA);
        GLES20.glDisable(GLES20.GL_DEPTH_TEST);
        GLES20.glUseProgram(program);
        GLES20.glEnableVertexAttribArray(aXz);
        for (Plane plane : planes) {
            if (plane.getTrackingState() != TrackingState.TRACKING || plane.getSubsumedBy() != null) continue;
            FloatBuffer polygon = plane.getPolygon();
            int n = polygon.limit() / 2;
            if (n < 3) continue;
            fillVertices(polygon, n);
            plane.getCenterPose().toMatrix(model, 0);
            Matrix.multiplyMM(modelView, 0, view, 0, model, 0);
            Matrix.multiplyMM(mvp, 0, projection, 0, modelView, 0);
            GLES20.glUniformMatrix4fv(uMvp, 1, false, mvp, 0);
            GLES20.glVertexAttribPointer(aXz, 2, GLES20.GL_FLOAT, false, 0, vertices);
            GLES20.glUniform4fv(uColor, 1, FILL, 0);
            GLES20.glDrawArrays(GLES20.GL_TRIANGLE_FAN, 0, n + 2);
            GLES20.glUniform4fv(uColor, 1, OUTLINE, 0);
            GLES20.glLineWidth(2f);
            GLES20.glDrawArrays(GLES20.GL_LINE_LOOP, 1, n);
        }
        GLES20.glDisableVertexAttribArray(aXz);
        GLES20.glDisable(GLES20.GL_BLEND);
    }

    /** Fan layout: center (0,0), polygon points, first point again to close the fan. */
    private void fillVertices(FloatBuffer polygon, int n) {
        int needed = (n + 2) * 2;
        if (vertices.capacity() < needed) vertices = GlUtil.floatBuffer(needed * 2);
        vertices.clear();
        vertices.put(0f).put(0f);
        polygon.rewind();
        vertices.put(polygon);
        vertices.put(polygon.get(0)).put(polygon.get(1));
        vertices.flip();
    }
}
