package uz.usta360.app.measure;

import java.util.ArrayList;
import java.util.List;

/** Immutable-after-build snapshot of what the overlay draws this frame (screen pixels). Built on the GL thread. */
final class OverlayFrame {

    static final class Line {
        final float ax, ay, bx, by;
        final String label;
        final boolean live;

        Line(float ax, float ay, float bx, float by, String label, boolean live) {
            this.ax = ax;
            this.ay = ay;
            this.bx = bx;
            this.by = by;
            this.label = label;
            this.live = live;
        }
    }

    final List<Line> lines = new ArrayList<>();
    /** x,y pairs of placed points that are in front of the camera. */
    final List<float[]> dots = new ArrayList<>();
    /** Closed polygon to fill (area/room), or null. */
    float[] polygon;
    /** Reticle position; active = a valid surface/point is under it. */
    float reticleX;
    float reticleY;
    boolean reticleActive;
    /** False for the saved snapshot (no reticle in the photo). */
    boolean showReticle = true;
}
