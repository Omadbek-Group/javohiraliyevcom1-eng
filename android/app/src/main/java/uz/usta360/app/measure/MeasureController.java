package uz.usta360.app.measure;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Measurement state machine for one AR session (pure Java, unit-tested on the JVM).
 * Holds placed points in world space (meters) and derives segments, totals and the error estimate.
 *
 * Modes:
 *  - DISTANCE: two surface points.
 *  - POLYLINE: 2..maxPoints surface points (exactly maxPoints when the caller fixed the count).
 *  - AREA:     closed polygon of >= 3 surface points.
 *  - HEIGHT:   one surface point, then a point straight above/below it (vertical aim).
 *  - ROOM:     floor polygon of >= 3 corners, then {@link #startHeightPhase()} and a vertical point above the last corner.
 *  - SCAN:     like ROOM (the live room scanner adds doors/windows on top, see ScanOpenings).
 *
 * Not thread-safe: the renderer owns it on the GL thread.
 */
final class MeasureController {

    /** One summary of everything the UI and the result need. */
    static final class Summary {
        final List<int[]> segments;
        final double[] segmentLengths;
        /** Sum of segment lengths (area/room: polygon perimeter, without the vertical edge). */
        final double totalLengthM;
        final Double areaM2;
        final Double heightM;
        final double accuracyM;

        Summary(List<int[]> segments, double[] segmentLengths, double totalLengthM, Double areaM2, Double heightM, double accuracyM) {
            this.segments = segments;
            this.segmentLengths = segmentLengths;
            this.totalLengthM = totalLengthM;
            this.areaM2 = areaM2;
            this.heightM = heightM;
            this.accuracyM = accuracyM;
        }
    }

    private final MeasureOptions.Mode mode;
    private final int maxPoints;
    private final boolean fixedCount;
    private final List<float[]> points = new ArrayList<>();
    private final List<Double> errors = new ArrayList<>();
    /** ROOM only: number of floor corners once the height phase started, else -1. */
    private int floorCount = -1;

    MeasureController(MeasureOptions.Mode mode, int maxPoints, boolean fixedCount) {
        this.mode = mode;
        this.maxPoints = maxPoints;
        this.fixedCount = fixedCount;
    }

    /** ROOM and SCAN share the floor-corners + ceiling-height flow. */
    boolean roomLike() {
        return mode == MeasureOptions.Mode.ROOM || mode == MeasureOptions.Mode.SCAN;
    }

    /** Ceiling height once measured, else null. */
    Double height() {
        return heightValue();
    }

    int floorCount() {
        return floorCount;
    }

    MeasureOptions.Mode mode() {
        return mode;
    }

    int size() {
        return points.size();
    }

    List<float[]> points() {
        return Collections.unmodifiableList(points);
    }

    /** True while the next point must come from a vertical aim instead of a surface hit. */
    boolean needsVerticalPoint() {
        if (mode == MeasureOptions.Mode.HEIGHT) return points.size() == 1;
        if (roomLike()) return floorCount > 0 && points.size() == floorCount;
        return false;
    }

    /** Point the vertical aim is anchored to (HEIGHT: the first point, ROOM: the last floor corner). */
    float[] verticalBase() {
        if (mode == MeasureOptions.Mode.HEIGHT && !points.isEmpty()) return points.get(0);
        if (roomLike() && floorCount > 0) return points.get(floorCount - 1);
        return null;
    }

    boolean canAdd() {
        switch (mode) {
            case DISTANCE:
            case HEIGHT:
                return points.size() < 2;
            case ROOM:
            case SCAN:
                return floorCount < 0 ? points.size() < MeasureOptions.MAX_POINTS : points.size() == floorCount;
            default:
                return points.size() < maxPoints;
        }
    }

    boolean canFinish() {
        switch (mode) {
            case DISTANCE:
            case HEIGHT:
                return points.size() == 2;
            case POLYLINE:
                return fixedCount ? points.size() == maxPoints : points.size() >= 2;
            case AREA:
                return points.size() >= 3;
            case ROOM:
            case SCAN:
                return floorCount > 0 && points.size() == floorCount + 1;
            default:
                return false;
        }
    }

    /** ROOM: the floor polygon is complete and the user may switch to measuring the height. */
    boolean canStartHeightPhase() {
        return roomLike() && floorCount < 0 && points.size() >= 3;
    }

    boolean inHeightPhase() {
        return floorCount > 0;
    }

    void startHeightPhase() {
        if (canStartHeightPhase()) floorCount = points.size();
    }

    /** Adds a point; returns false when the mode does not accept more points. */
    boolean add(float[] p, double errorM) {
        if (!canAdd() || p == null || p.length < 3) return false;
        points.add(new float[] { p[0], p[1], p[2] });
        errors.add(errorM);
        return true;
    }

    /** Removes the last point (in ROOM height phase without a height point it returns to the floor phase). */
    boolean undo() {
        if (roomLike() && floorCount > 0 && points.size() == floorCount) {
            floorCount = -1;
            return true;
        }
        if (points.isEmpty()) return false;
        points.remove(points.size() - 1);
        errors.remove(errors.size() - 1);
        return true;
    }

    void clear() {
        points.clear();
        errors.clear();
        floorCount = -1;
    }

    /** Replaces positions with the latest anchor poses (ARCore refines anchors over time). Same count required. */
    void updatePosition(int index, float[] p) {
        if (index >= 0 && index < points.size() && p != null) points.set(index, new float[] { p[0], p[1], p[2] });
    }

    /** Index of the point a live preview line starts from, or -1. */
    int previewFrom() {
        if (needsVerticalPoint()) return mode == MeasureOptions.Mode.HEIGHT ? 0 : floorCount - 1;
        if (!canAdd() || points.isEmpty()) return -1;
        return points.size() - 1;
    }

    Summary summarize() {
        List<int[]> segs = buildSegments();
        double[] lengths = new double[segs.size()];
        double total = 0;
        for (int i = 0; i < segs.size(); i++) {
            int[] s = segs.get(i);
            lengths[i] = MeasureGeometry.distance(points.get(s[0]), points.get(s[1]));
            if (!isVerticalSegment(s)) total += lengths[i];
        }
        Double area = null;
        List<float[]> polygon = polygon();
        if (polygon.size() >= 3) area = MeasureGeometry.polygonArea(polygon);
        Double height = heightValue();
        double[] errs = new double[errors.size()];
        for (int i = 0; i < errs.length; i++) errs[i] = errors.get(i);
        return new Summary(segs, lengths, total, area, height, MeasureGeometry.combinedError(errs));
    }

    /** Floor/area polygon vertices (AREA: all points, ROOM: floor corners), empty otherwise. */
    List<float[]> polygon() {
        if (mode == MeasureOptions.Mode.AREA) return points();
        if (roomLike()) {
            int n = floorCount > 0 ? floorCount : points.size();
            return Collections.unmodifiableList(points.subList(0, n));
        }
        return Collections.emptyList();
    }

    /** Largest per-point error — drives the "tracking quality" hint. */
    double maxPointError() {
        double max = 0;
        for (double e : errors) max = Math.max(max, e);
        return max;
    }

    private Double heightValue() {
        if (mode == MeasureOptions.Mode.HEIGHT && points.size() == 2) {
            return (double) Math.abs(points.get(1)[1] - points.get(0)[1]);
        }
        if (roomLike() && floorCount > 0 && points.size() == floorCount + 1) {
            return (double) Math.abs(points.get(floorCount)[1] - points.get(floorCount - 1)[1]);
        }
        return null;
    }

    private boolean isVerticalSegment(int[] s) {
        return roomLike() && floorCount > 0 && s[1] == floorCount;
    }

    private List<int[]> buildSegments() {
        List<int[]> segs = new ArrayList<>();
        int n = points.size();
        boolean closed = mode == MeasureOptions.Mode.AREA || roomLike();
        int chain = roomLike() && floorCount > 0 ? floorCount : n;
        for (int i = 1; i < chain; i++) segs.add(new int[] { i - 1, i });
        if (closed && chain >= 3) segs.add(new int[] { chain - 1, 0 });
        if (roomLike() && floorCount > 0 && n == floorCount + 1) segs.add(new int[] { floorCount - 1, floorCount });
        return segs;
    }
}
