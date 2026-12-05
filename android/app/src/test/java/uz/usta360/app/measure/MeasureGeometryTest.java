package uz.usta360.app.measure;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import org.junit.Test;

public class MeasureGeometryTest {

    private static final double EPS = 1e-6;

    private static float[] p(double x, double y, double z) {
        return new float[] { (float) x, (float) y, (float) z };
    }

    @Test
    public void distanceIsEuclidean() {
        assertEquals(5.0, MeasureGeometry.distance(p(0, 0, 0), p(3, 0, 4)), EPS);
        assertEquals(Math.sqrt(3), MeasureGeometry.distance(p(1, 1, 1), p(2, 2, 2)), 1e-6);
    }

    @Test
    public void pathLengthOpenAndClosed() {
        List<float[]> square = Arrays.asList(p(0, 0, 0), p(2, 0, 0), p(2, 0, 3), p(0, 0, 3));
        assertEquals(7.0, MeasureGeometry.pathLength(square, false), EPS);
        assertEquals(10.0, MeasureGeometry.pathLength(square, true), EPS);
        assertEquals(0.0, MeasureGeometry.pathLength(Collections.singletonList(p(1, 1, 1)), true), EPS);
    }

    @Test
    public void polygonAreaOnFloorPlane() {
        // 4 m x 3 m room on the floor (y = -1.4, typical phone height below camera origin)
        List<float[]> room = Arrays.asList(p(0, -1.4, 0), p(4, -1.4, 0), p(4, -1.4, 3), p(0, -1.4, 3));
        assertEquals(12.0, MeasureGeometry.polygonArea(room), 1e-4);
    }

    @Test
    public void polygonAreaOnWallPlaneAndOrderIndependence() {
        // 2.5 m wide x 2.7 m high wall in the x/y plane, listed clockwise
        List<float[]> wall = Arrays.asList(p(0, 0, 1), p(0, 2.7, 1), p(2.5, 2.7, 1), p(2.5, 0, 1));
        assertEquals(6.75, MeasureGeometry.polygonArea(wall), 1e-4);
    }

    @Test
    public void polygonAreaLShapeAndDegenerate() {
        // L-shape: 4x4 square minus a 2x2 corner = 12
        List<float[]> l = Arrays.asList(p(0, 0, 0), p(4, 0, 0), p(4, 0, 2), p(2, 0, 2), p(2, 0, 4), p(0, 0, 4));
        assertEquals(12.0, MeasureGeometry.polygonArea(l), 1e-4);
        assertEquals(0.0, MeasureGeometry.polygonArea(Arrays.asList(p(0, 0, 0), p(1, 0, 0))), EPS);
    }

    @Test
    public void verticalPointProjectsCenterRayOntoVerticalLine() {
        float[] base = p(0, 0, -2);
        float[] camera = p(0, 1.5, 0);
        // looking 45 degrees up towards the wall 2 m away: hits 2 m above the camera
        double s = Math.sqrt(0.5);
        float[] top = MeasureGeometry.verticalPoint(base, camera, p(0, s, -s));
        assertNotNull(top);
        assertEquals(0.0, top[0], EPS);
        assertEquals(3.5, top[1], 1e-5);
        assertEquals(-2.0, top[2], EPS);
    }

    @Test
    public void verticalPointRejectsParallelAndBackwardRays() {
        float[] base = p(0, 0, -2);
        assertNull(MeasureGeometry.verticalPoint(base, p(0, 1.5, 0), p(1, 0, 0)));
        assertNull(MeasureGeometry.verticalPoint(base, p(0, 1.5, 0), p(0, 0, 1)));
        assertNull(MeasureGeometry.verticalPoint(base, p(0, 1.5, -2), p(0, 1, 0)));
    }

    @Test
    public void errorModelGrowsWithDistanceAndOffPlane() {
        assertEquals(0.01 + 0.015 * 2, MeasureGeometry.pointError(2, true), EPS);
        assertEquals(2 * (0.01 + 0.015 * 2), MeasureGeometry.pointError(2, false), EPS);
        assertEquals(0.01, MeasureGeometry.pointError(-5, true), EPS);
        assertEquals(5.0, MeasureGeometry.combinedError(new double[] { 3, 4 }), EPS);
        assertEquals(0.0, MeasureGeometry.combinedError(new double[0]), EPS);
    }

    @Test
    public void formatsLengthsAndAreas() {
        assertEquals("87 cm", MeasureGeometry.formatLength(0.87, false, Locale.US, "cm", "m", "ft"));
        assertEquals("2.45 m", MeasureGeometry.formatLength(2.45, false, Locale.US, "cm", "m", "ft"));
        assertEquals("3.28 ft", MeasureGeometry.formatLength(1.0, true, Locale.US, "cm", "m", "ft"));
        assertEquals("12.00 m²", MeasureGeometry.formatArea(12, false, Locale.US, "m²", "ft²"));
        assertEquals("107.6 ft²", MeasureGeometry.formatArea(10, true, Locale.US, "m²", "ft²"));
    }
}
