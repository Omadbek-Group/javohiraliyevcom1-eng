package uz.usta360.app.measure;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.List;
import org.junit.Test;

public class ScanOpeningsTest {

    private static final float EPS = 1e-4f;
    // 5 m x 4 m room, floor at y = 0; wall 0 runs along x at z = 0
    private static final List<float[]> ROOM = Arrays.asList(
        new float[] { 0, 0, 0 }, new float[] { 5, 0, 0 }, new float[] { 5, 0, -4 }, new float[] { 0, 0, -4 });

    private static ScanOpenings.WallHit aim(float x, float y, float tx, float ty) {
        // camera at (x, 1.5, -2) looking at (tx, ty) on wall 0 (z = 0)
        float[] o = { x, 1.5f, -2f };
        float[] d = { tx - x, ty - 1.5f, 2f };
        return ScanOpenings.hit(ROOM, 0f, 2.7f, o, d);
    }

    @Test
    public void rayHitsTheNearestWallAtTheRightSpot() {
        ScanOpenings.WallHit h = aim(2.5f, 1.5f, 1.2f, 0.5f);
        assertNotNull(h);
        assertEquals(0, h.edge);
        assertEquals(1.2f, h.along, EPS);
        assertEquals(0.5f, h.z, EPS);
    }

    @Test
    public void rayAboveTheCeilingMissesTheWall() {
        assertNull(aim(2.5f, 1.5f, 1.2f, 3.5f));
    }

    @Test
    public void twoCornersMakeADoorAndAWindow() {
        ScanOpenings s = new ScanOpenings();
        assertTrue(s.add(aim(2.5f, 1.5f, 1.0f, 0.05f)));
        assertTrue(s.add(aim(2.5f, 1.5f, 1.9f, 2.1f)));
        assertTrue(s.add(aim(2.5f, 1.5f, 3.0f, 0.9f)));
        assertTrue(s.add(aim(2.5f, 1.5f, 4.2f, 2.1f)));
        assertEquals(2, s.openings().size());
        ScanOpenings.Opening door = s.openings().get(0);
        assertTrue(door.isDoor());
        assertEquals(0f, door.sill(), EPS);
        assertEquals(0.9f, door.a1 - door.a0, EPS);
        ScanOpenings.Opening window = s.openings().get(1);
        assertFalse(window.isDoor());
        assertEquals(0.9f, window.sill(), EPS);
    }

    @Test
    public void tinyOrCrossWallOpeningsAreRejectedAndUndoWorks() {
        ScanOpenings s = new ScanOpenings();
        assertTrue(s.add(aim(2.5f, 1.5f, 1.0f, 1.0f)));
        assertFalse(s.add(aim(2.5f, 1.5f, 1.05f, 1.05f)));
        assertTrue(s.undo());
        assertEquals(0, s.count());
        assertFalse(s.undo());
    }

    @Test
    public void scanRoomFinishesWithHeightAndOpenings() {
        MeasureController c = new MeasureController(MeasureOptions.Mode.SCAN, MeasureOptions.MAX_POINTS, false);
        for (float[] p : ROOM) c.add(p, 0.01);
        c.startHeightPhase();
        c.add(new float[] { 0, 2.7f, -4 }, 0.01);
        assertTrue(c.canFinish());
        ScanOpenings s = new ScanOpenings();
        s.add(aim(2.5f, 1.5f, 1.0f, 0f));
        s.add(aim(2.5f, 1.5f, 1.9f, 2.1f));
        assertEquals(2.7, c.height(), 1e-3);
        ScanOpenings.Opening d = s.openings().get(0);
        assertEquals(1.45f, (d.a0 + d.a1) / 2f, EPS); // the offset toScanJson writes
        assertEquals(2.1f, d.z1 - d.sill(), EPS);
    }
}
