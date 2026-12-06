package uz.usta360.app.measure;

import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Serializes a finished measurement for JS (see NativeMeasureResult in src/core/native.ts).
 * All values are meters / square meters in ARCore world space (+Y up).
 */
final class MeasureResult {

    /** Per-point error thresholds of the "tracking quality" hint (meters). */
    static final double GOOD_MAX_ERROR = 0.03;
    static final double FAIR_MAX_ERROR = 0.06;

    private MeasureResult() {}

    static String quality(double maxPointError) {
        if (maxPointError <= GOOD_MAX_ERROR) return "good";
        if (maxPointError <= FAIR_MAX_ERROR) return "fair";
        return "poor";
    }

    static String toJson(MeasureOptions.Mode mode, MeasureController c) {
        MeasureController.Summary s = c.summarize();
        try {
            JSONObject o = new JSONObject();
            o.put("mode", MeasureOptions.modeName(mode));
            JSONArray points = new JSONArray();
            List<float[]> pts = c.points();
            for (float[] p : pts) {
                points.put(new JSONObject().put("x", round(p[0])).put("y", round(p[1])).put("z", round(p[2])));
            }
            o.put("points", points);
            JSONArray segments = new JSONArray();
            for (int i = 0; i < s.segments.size(); i++) {
                int[] seg = s.segments.get(i);
                segments.put(new JSONObject().put("from", seg[0]).put("to", seg[1]).put("lengthM", round(s.segmentLengths[i])));
            }
            o.put("segments", segments);
            o.put("totalLengthM", round(s.totalLengthM));
            o.put("areaM2", s.areaM2 == null ? JSONObject.NULL : round(s.areaM2));
            o.put("heightM", s.heightM == null ? JSONObject.NULL : round(s.heightM));
            o.put("accuracyM", pts.isEmpty() ? JSONObject.NULL : round(s.accuracyM));
            o.put("trackingQuality", quality(c.maxPointError()));
            return o.toString();
        } catch (JSONException e) {
            throw new IllegalStateException("Cannot serialize measurement", e);
        }
    }

    /** SCAN: the measure JSON plus "openings" (edgeIndex = floor corner i → i+1, offset = center along that wall). */
    static String toScanJson(MeasureController c, ScanOpenings openings) {
        try {
            JSONObject o = new JSONObject(toJson(MeasureOptions.Mode.SCAN, c));
            JSONArray list = new JSONArray();
            for (ScanOpenings.Opening op : openings.openings()) {
                list.put(new JSONObject()
                    .put("edgeIndex", op.edge)
                    .put("kind", op.isDoor() ? "door" : "window")
                    .put("offset", round((op.a0 + op.a1) / 2.0))
                    .put("width", round(op.a1 - op.a0))
                    .put("height", round(op.z1 - op.sill()))
                    .put("sillHeight", round(op.sill())));
            }
            o.put("openings", list);
            return o.toString();
        } catch (JSONException e) {
            throw new IllegalStateException("Cannot serialize scan", e);
        }
    }

    /** 0.1 mm steps: far finer than ARCore delivers, keeps the JSON small and stable. */
    private static double round(double v) {
        return Math.round(v * 10000.0) / 10000.0;
    }
}
