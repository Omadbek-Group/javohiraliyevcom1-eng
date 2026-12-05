package uz.usta360.app.measure;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class MeasureControllerTest {

    private static final double EPS = 1e-5;

    private static float[] p(double x, double y, double z) {
        return new float[] { (float) x, (float) y, (float) z };
    }

    @Test
    public void distanceTakesExactlyTwoPoints() {
        MeasureController c = new MeasureController(MeasureOptions.Mode.DISTANCE, 2, false);
        assertFalse(c.canFinish());
        assertTrue(c.add(p(0, 0, 0), 0.01));
        assertTrue(c.add(p(3, 0, 4), 0.02));
        assertFalse(c.add(p(9, 9, 9), 0.01));
        assertTrue(c.canFinish());
        MeasureController.Summary s = c.summarize();
        assertEquals(1, s.segments.size());
        assertEquals(5.0, s.totalLengthM, EPS);
        assertNull(s.areaM2);
        assertNull(s.heightM);
        assertEquals(Math.sqrt(0.0005), s.accuracyM, EPS);
    }

    @Test
    public void polylineWithFixedCountFinishesOnlyAtTheCount() {
        MeasureController c = new MeasureController(MeasureOptions.Mode.POLYLINE, 3, true);
        c.add(p(0, 0, 0), 0.01);
        c.add(p(0.9, 0, 0), 0.01);
        assertFalse(c.canFinish());
        c.add(p(0.9, 2.1, 0), 0.01);
        assertTrue(c.canFinish());
        assertFalse(c.canAdd());
        MeasureController.Summary s = c.summarize();
        assertEquals(0.9, s.segmentLengths[0], EPS);
        assertEquals(2.1, s.segmentLengths[1], EPS);
        assertEquals(3.0, s.totalLengthM, EPS);
    }

    @Test
    public void areaClosesThePolygonAndComputesPerimeter() {
        MeasureController c = new MeasureController(MeasureOptions.Mode.AREA, MeasureOptions.MAX_POINTS, false);
        c.add(p(0, -1, 0), 0.01);
        c.add(p(4, -1, 0), 0.01);
        assertFalse(c.canFinish());
        c.add(p(4, -1, 3), 0.01);
        c.add(p(0, -1, 3), 0.01);
        assertTrue(c.canFinish());
        MeasureController.Summary s = c.summarize();
        assertEquals(4, s.segments.size());
        assertEquals(14.0, s.totalLengthM, EPS);
        assertEquals(12.0, s.areaM2, 1e-4);
    }

    @Test
    public void heightNeedsVerticalSecondPoint() {
        MeasureController c = new MeasureController(MeasureOptions.Mode.HEIGHT, 2, false);
        assertFalse(c.needsVerticalPoint());
        c.add(p(1, -1.4, -2), 0.02);
        assertTrue(c.needsVerticalPoint());
        assertEquals(0, c.previewFrom());
        c.add(p(1, 1.3, -2), 0.04);
        assertTrue(c.canFinish());
        assertEquals(2.7, c.summarize().heightM, EPS);
    }

    @Test
    public void roomMeasuresFloorThenHeight() {
        MeasureController c = new MeasureController(MeasureOptions.Mode.ROOM, MeasureOptions.MAX_POINTS, false);
        c.add(p(0, 0, 0), 0.01);
        c.add(p(5, 0, 0), 0.01);
        assertFalse(c.canStartHeightPhase());
        c.add(p(5, 0, 4), 0.01);
        c.add(p(0, 0, 4), 0.01);
        assertTrue(c.canStartHeightPhase());
        assertFalse(c.canFinish());
        c.startHeightPhase();
        assertTrue(c.needsVerticalPoint());
        assertEquals(3, c.previewFrom());
        assertEquals(4, c.verticalBase()[2], EPS);
        c.add(p(0, 2.8, 4), 0.03);
        assertTrue(c.canFinish());
        assertFalse(c.canAdd());
        MeasureController.Summary s = c.summarize();
        assertEquals(20.0, s.areaM2, 1e-4);
        assertEquals(2.8, s.heightM, EPS);
        assertEquals(18.0, s.totalLengthM, EPS); // vertical edge is not part of the perimeter
        assertEquals(5, s.segments.size());
    }

    @Test
    public void undoStepsBackThroughRoomPhases() {
        MeasureController c = new MeasureController(MeasureOptions.Mode.ROOM, MeasureOptions.MAX_POINTS, false);
        c.add(p(0, 0, 0), 0.01);
        c.add(p(1, 0, 0), 0.01);
        c.add(p(1, 0, 1), 0.01);
        c.startHeightPhase();
        c.add(p(1, 2, 1), 0.01);
        assertTrue(c.undo());
        assertEquals(3, c.size());
        assertTrue(c.inHeightPhase());
        assertTrue(c.undo());
        assertFalse(c.inHeightPhase());
        assertEquals(3, c.size());
        assertTrue(c.undo());
        assertEquals(2, c.size());
        c.clear();
        assertEquals(0, c.size());
        assertFalse(c.undo());
    }

    @Test
    public void rejectsInvalidPointsAndKeepsCopies() {
        MeasureController c = new MeasureController(MeasureOptions.Mode.DISTANCE, 2, false);
        assertFalse(c.add(null, 0.01));
        assertFalse(c.add(new float[] { 1, 2 }, 0.01));
        float[] original = p(1, 2, 3);
        c.add(original, 0.01);
        original[0] = 99;
        assertEquals(1, c.points().get(0)[0], EPS);
        c.updatePosition(0, p(1.5, 2, 3));
        assertEquals(1.5, c.points().get(0)[0], EPS);
        c.updatePosition(5, p(0, 0, 0)); // out of range: ignored
        assertEquals(1, c.size());
    }

    @Test
    public void qualityThresholds() {
        assertEquals("good", MeasureResult.quality(0.02));
        assertEquals("fair", MeasureResult.quality(0.05));
        assertEquals("poor", MeasureResult.quality(0.2));
    }
}
