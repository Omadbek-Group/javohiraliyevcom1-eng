package uz.usta360.app.measure;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Live room scanner: doors / windows marked on the measured walls (pure Java, unit-tested).
 * The user aims at one corner of an opening, taps, aims at the opposite corner, taps. Both corners are
 * found by intersecting the camera ray with the vertical wall planes through the floor polygon edges.
 * Wall i runs from corner i to corner i+1 (same order as the app's RoomScanResult edges).
 */
final class ScanOpenings {

    /** Openings whose bottom is closer to the floor than this are doors. */
    static final float DOOR_MAX_SILL_M = 0.15f;
    static final float MIN_SIZE_M = 0.2f;

    /** Where the camera ray meets a wall. */
    static final class WallHit {
        final int edge;
        /** Meters along the wall from its start corner. */
        final float along;
        /** Meters above the floor. */
        final float z;
        final float[] point;

        WallHit(int edge, float along, float z, float[] point) {
            this.edge = edge;
            this.along = along;
            this.z = z;
            this.point = point;
        }
    }

    static final class Opening {
        final int edge;
        final float a0, a1, z0, z1;

        Opening(int edge, float a0, float a1, float z0, float z1) {
            this.edge = edge;
            this.a0 = a0;
            this.a1 = a1;
            this.z0 = z0;
            this.z1 = z1;
        }

        boolean isDoor() {
            return z0 < DOOR_MAX_SILL_M;
        }

        float sill() {
            return isDoor() ? 0f : z0;
        }
    }

    private final List<Opening> done = new ArrayList<>();
    private WallHit pending;

    List<Opening> openings() {
        return Collections.unmodifiableList(done);
    }

    WallHit pending() {
        return pending;
    }

    int count() {
        return done.size() + (pending != null ? 1 : 0);
    }

    /**
     * Nearest wall the ray (origin, dir) hits in front of the camera, inside the wall's length and between floor and ceiling.
     * corners: floor polygon (world xyz, +Y up), floorY: floor level, height: ceiling height.
     */
    static WallHit hit(List<float[]> corners, float floorY, float height, float[] origin, float[] dir) {
        int n = corners.size();
        WallHit best = null;
        float bestT = Float.MAX_VALUE;
        for (int i = 0; i < n; i++) {
            float[] a = corners.get(i);
            float[] b = corners.get((i + 1) % n);
            float ux = b[0] - a[0], uz = b[2] - a[2];
            float len = (float) Math.hypot(ux, uz);
            if (len < 1e-3f) continue;
            ux /= len;
            uz /= len;
            // wall plane normal (horizontal, perpendicular to the edge)
            float nx = -uz, nz = ux;
            float denom = nx * dir[0] + nz * dir[2];
            if (Math.abs(denom) < 1e-4f) continue;
            float t = (nx * (a[0] - origin[0]) + nz * (a[2] - origin[2])) / denom;
            if (t <= 0.05f || t >= bestT) continue;
            float px = origin[0] + t * dir[0], py = origin[1] + t * dir[1], pz = origin[2] + t * dir[2];
            float along = (px - a[0]) * ux + (pz - a[2]) * uz;
            float z = py - floorY;
            if (along < 0 || along > len || z < -0.05f || z > height + 0.05f) continue;
            bestT = t;
            best = new WallHit(i, along, Math.max(0f, Math.min(height, z)), new float[] { px, py, pz });
        }
        return best;
    }

    /** First tap starts an opening, the second (on the same wall) completes it. Returns true when the hit was used. */
    boolean add(WallHit h) {
        if (h == null) return false;
        if (pending == null) {
            pending = h;
            return true;
        }
        if (h.edge != pending.edge) return false;
        float a0 = Math.min(pending.along, h.along), a1 = Math.max(pending.along, h.along);
        float z0 = Math.min(pending.z, h.z), z1 = Math.max(pending.z, h.z);
        if (a1 - a0 < MIN_SIZE_M || z1 - z0 < MIN_SIZE_M) return false;
        done.add(new Opening(h.edge, a0, a1, z0 < DOOR_MAX_SILL_M ? 0f : z0, z1));
        pending = null;
        return true;
    }

    boolean undo() {
        if (pending != null) {
            pending = null;
            return true;
        }
        if (done.isEmpty()) return false;
        done.remove(done.size() - 1);
        return true;
    }

    void clear() {
        done.clear();
        pending = null;
    }

    /** Opening rectangle corners in world space (for the AR overlay). */
    static float[][] corners(List<float[]> floor, float floorY, int edge, float a0, float a1, float z0, float z1) {
        float[] a = floor.get(edge);
        float[] b = floor.get((edge + 1) % floor.size());
        float len = (float) Math.hypot(b[0] - a[0], b[2] - a[2]);
        float ux = (b[0] - a[0]) / len, uz = (b[2] - a[2]) / len;
        float[][] out = new float[4][];
        float[][] uv = { { a0, z0 }, { a1, z0 }, { a1, z1 }, { a0, z1 } };
        for (int k = 0; k < 4; k++) out[k] = new float[] { a[0] + ux * uv[k][0], floorY + uv[k][1], a[2] + uz * uv[k][0] };
        return out;
    }
}
