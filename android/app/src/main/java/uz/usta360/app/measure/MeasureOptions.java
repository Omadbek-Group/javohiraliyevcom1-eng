package uz.usta360.app.measure;

import java.util.Locale;
import org.json.JSONObject;

/**
 * Options passed from JS (src/core/native.ts → startMeasure). All visible texts arrive as {@code labels}
 * so the AR screen speaks the same language as the app (uz / ru / en); English fallbacks only guard
 * against a missing key.
 */
final class MeasureOptions {

    enum Mode { DISTANCE, POLYLINE, AREA, HEIGHT, ROOM, SCAN }

    static final int MAX_POINTS = 50;

    final Mode mode;
    final boolean imperial;
    final boolean haptics;
    final int maxPoints;
    final Locale locale;
    private final JSONObject labels;

    private MeasureOptions(Mode mode, boolean imperial, boolean haptics, int maxPoints, Locale locale, JSONObject labels) {
        this.mode = mode;
        this.imperial = imperial;
        this.haptics = haptics;
        this.maxPoints = maxPoints;
        this.locale = locale;
        this.labels = labels;
    }

    static MeasureOptions parse(String json) {
        JSONObject o;
        try {
            o = new JSONObject(json == null ? "{}" : json);
        } catch (Exception e) {
            o = new JSONObject();
        }
        Mode mode = parseMode(o.optString("mode", "distance"));
        int fixed = mode == Mode.DISTANCE || mode == Mode.HEIGHT ? 2 : MAX_POINTS;
        int requested = o.optInt("maxPoints", 0);
        int maxPoints = mode == Mode.POLYLINE && requested >= 2 && requested <= MAX_POINTS ? requested : fixed;
        String lang = o.optString("lang", "uz");
        JSONObject labels = o.optJSONObject("labels");
        return new MeasureOptions(
            mode,
            "imperial".equals(o.optString("units", "metric")),
            o.optBoolean("haptics", true),
            maxPoints,
            Locale.forLanguageTag(lang.isEmpty() ? "uz" : lang),
            labels == null ? new JSONObject() : labels
        );
    }

    static Mode parseMode(String raw) {
        switch (raw) {
            case "polyline": return Mode.POLYLINE;
            case "area": return Mode.AREA;
            case "height": return Mode.HEIGHT;
            case "room": return Mode.ROOM;
            case "scan": return Mode.SCAN;
            default: return Mode.DISTANCE;
        }
    }

    static String modeName(Mode mode) {
        return mode.name().toLowerCase(Locale.ROOT);
    }

    /** True when a polyline must have exactly {@link #maxPoints} points (e.g. door/window: 3 corners). */
    boolean fixedCount() {
        return mode == Mode.POLYLINE && maxPoints < MAX_POINTS;
    }

    String label(String key, String fallback) {
        String v = labels.optString(key, "");
        return v.isEmpty() ? fallback : v;
    }

    /** Replaces {value} in a label template. */
    String label(String key, String fallback, String value) {
        return label(key, fallback).replace("{value}", value);
    }

    String formatLength(double m) {
        return MeasureGeometry.formatLength(m, imperial, locale, label("unitCm", "cm"), label("unitM", "m"), label("unitFt", "ft"));
    }

    String formatArea(double m2) {
        return MeasureGeometry.formatArea(m2, imperial, locale, label("unitM2", "m²"), label("unitFt2", "ft²"));
    }
}
