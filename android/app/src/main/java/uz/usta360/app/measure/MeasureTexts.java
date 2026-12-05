package uz.usta360.app.measure;

import com.google.ar.core.TrackingFailureReason;

/**
 * Turns the controller + tracking situation into the localized texts of the AR screen.
 * Labels come from the web app (uz / ru / en); the English fallbacks only guard against a missing key.
 */
final class MeasureTexts {

    /** What the camera currently sees at the reticle. */
    enum Aim { NOT_TRACKING, SEARCHING, NO_SURFACE, READY }

    private final MeasureOptions options;

    MeasureTexts(MeasureOptions options) {
        this.options = options;
    }

    String trackingMessage(TrackingFailureReason reason) {
        switch (reason) {
            case EXCESSIVE_MOTION: return options.label("track.motion", "Move the phone more slowly");
            case INSUFFICIENT_LIGHT: return options.label("track.light", "Too dark: turn on more light");
            case INSUFFICIENT_FEATURES: return options.label("track.features", "Aim at a textured surface");
            case CAMERA_UNAVAILABLE: return options.label("track.camera", "Camera is busy in another app");
            case BAD_STATE: return options.label("track.bad", "AR stopped; close and reopen the measurement");
            default: return options.label("track.initializing", "Move the phone slowly to start");
        }
    }

    UiState build(MeasureController c, Aim aim, String trackingText) {
        MeasureController.Summary s = c.summarize();
        boolean verticalAim = c.needsVerticalPoint();
        String status;
        switch (aim) {
            case NOT_TRACKING: status = trackingText; break;
            case SEARCHING: status = verticalAim ? null : options.label("track.searching", "Looking for surfaces: move the phone slowly"); break;
            case NO_SURFACE: status = verticalAim ? null : options.label("track.noSurface", "No surface under the center point"); break;
            default: status = null;
        }
        boolean aimOk = aim == Aim.READY || (verticalAim && aim != Aim.NOT_TRACKING);
        return new UiState(
            status,
            instruction(c),
            total(c, s),
            c.size() == 0 ? null : options.label("accuracy", "Estimated error ±{value}", options.formatLength(s.accuracyM)),
            c.canAdd() && aimOk,
            c.size() > 0 || c.inHeightPhase(),
            c.canFinish(),
            c.canStartHeightPhase()
        );
    }

    private String instruction(MeasureController c) {
        if (c.canFinish()) return options.label("hint.complete", "Done: tap Done to save");
        if (c.canStartHeightPhase()) return options.label("hint.roomStep", "Floor outlined: tap Height, or add corners");
        if (c.needsVerticalPoint()) {
            return c.mode() == MeasureOptions.Mode.ROOM
                ? options.label("hint.roomHeight", "Aim at the ceiling straight above the last corner")
                : options.label("hint.vertical", "Tilt up and aim at the top point straight above");
        }
        if (c.mode() == MeasureOptions.Mode.AREA && c.size() >= 1) return options.label("hint.area", "Add corners around the surface (at least 3)");
        if (c.mode() == MeasureOptions.Mode.ROOM && c.size() >= 1) return options.label("hint.roomFloor", "Add floor corners around the room");
        return c.size() == 0
            ? options.label("hint.point", "Aim the center point at the start and tap +")
            : options.label("hint.next", "Aim at the next point and tap +");
    }

    private String total(MeasureController c, MeasureController.Summary s) {
        if (c.size() == 0) return null;
        StringBuilder b = new StringBuilder();
        if (s.areaM2 != null) {
            b.append(options.label("total.area", "Area {value}", options.formatArea(s.areaM2)));
            b.append("  ·  ").append(options.label("total.perimeter", "Perimeter {value}", options.formatLength(s.totalLengthM)));
        } else if (c.mode() != MeasureOptions.Mode.HEIGHT && s.totalLengthM > 0) {
            b.append(options.label("total.length", "{value}", options.formatLength(s.totalLengthM)));
        }
        if (s.heightM != null) {
            if (b.length() > 0) b.append("  ·  ");
            b.append(options.label("total.height", "Height {value}", options.formatLength(s.heightM)));
        }
        return b.length() == 0 ? null : b.toString();
    }
}
