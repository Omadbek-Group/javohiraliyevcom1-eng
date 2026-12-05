package uz.usta360.app.measure;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class ScreenProjectorTest {

    private static final float[] IDENTITY = { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 };

    /** Standard OpenGL perspective (column-major), 90° vertical FOV, square aspect. */
    private static float[] perspective(float near, float far) {
        float f = 1f; // cot(45°)
        return new float[] {
            f, 0, 0, 0,
            0, f, 0, 0,
            0, 0, (far + near) / (near - far), -1,
            0, 0, 2 * far * near / (near - far), 0,
        };
    }

    @Test
    public void multiplyWithIdentityKeepsMatrix() {
        float[] m = perspective(0.1f, 100f);
        float[] out = new float[16];
        ScreenProjector.multiply(out, m, IDENTITY);
        assertArrayEquals(m, out, 1e-6f);
    }

    @Test
    public void projectsCenterAndOffAxisPoints() {
        ScreenProjector sp = new ScreenProjector();
        sp.update(perspective(0.1f, 100f), IDENTITY, 1000, 1000);
        float[] center = sp.project(new float[] { 0, 0, -2 });
        assertNotNull(center);
        assertEquals(500f, center[0], 1e-3f);
        assertEquals(500f, center[1], 1e-3f);
        // 45° to the right and up → right/top edge of a 90° FOV
        float[] corner = sp.project(new float[] { 2, 2, -2 });
        assertNotNull(corner);
        assertEquals(1000f, corner[0], 1e-3f);
        assertEquals(0f, corner[1], 1e-3f);
    }

    @Test
    public void pointsBehindTheCameraAreHidden() {
        ScreenProjector sp = new ScreenProjector();
        sp.update(perspective(0.1f, 100f), IDENTITY, 800, 600);
        assertNull(sp.project(new float[] { 0, 0, 3 }));
        assertNull(sp.projectSegment(new float[] { 0, 0, 1 }, new float[] { 1, 0, 2 }));
    }

    @Test
    public void segmentCrossingTheCameraIsClipped() {
        ScreenProjector sp = new ScreenProjector();
        sp.update(perspective(0.1f, 100f), IDENTITY, 1000, 1000);
        float[] seg = sp.projectSegment(new float[] { 0, -1, -2 }, new float[] { 0, -1, 2 });
        assertNotNull(seg);
        assertEquals(500f, seg[0], 1e-3f);
        assertEquals(750f, seg[1], 1e-3f); // visible end: 1 m below at 2 m distance
        assertEquals(500f, seg[2], 1e-3f);
        // the clipped end lies far below the screen (close to the camera), never NaN/flipped above
        assertEquals(true, seg[3] > 1000f);
    }
}
