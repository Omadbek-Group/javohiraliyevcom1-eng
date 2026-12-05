package uz.usta360.app.gallery;

import java.io.File;
import java.util.Locale;

/** Input validation and file naming for {@link UstaGalleryPlugin} (pure Java, unit-tested). */
final class GalleryRequest {

    private static final int MAX_NAME = 80;

    private GalleryRequest() {}

    /** Null when valid, otherwise a short developer-facing reason. */
    static String validate(String base64, String path, String mimeType, String kind) {
        boolean hasData = base64 != null && !base64.isEmpty();
        boolean hasPath = path != null && !path.isEmpty();
        if (hasData == hasPath) return "Pass exactly one of base64 or path";
        if (!"image".equals(kind) && !"video".equals(kind)) return "kind must be image or video";
        if (mimeType == null || !mimeType.startsWith(kind + "/")) return "mimeType must match kind";
        return null;
    }

    /** Removes characters Android rejects, limits the length and makes sure the extension matches the MIME type. */
    static String safeName(String raw, String mimeType) {
        String name = raw == null ? "" : raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", " ").replaceAll("\\s+", " ").trim();
        String ext = extensionFor(mimeType);
        if (name.isEmpty()) name = "usta360";
        if (!name.toLowerCase(Locale.ROOT).endsWith("." + ext)) name = name + "." + ext;
        if (name.length() > MAX_NAME) name = name.substring(name.length() - MAX_NAME);
        return name;
    }

    static String extensionFor(String mimeType) {
        switch (mimeType == null ? "" : mimeType.toLowerCase(Locale.ROOT)) {
            case "image/jpeg": return "jpg";
            case "image/png": return "png";
            case "image/webp": return "webp";
            case "video/mp4": return "mp4";
            case "video/webm": return "webm";
            default:
                int slash = mimeType == null ? -1 : mimeType.indexOf('/');
                return slash >= 0 ? mimeType.substring(slash + 1).replaceAll("[^a-z0-9]", "") : "bin";
        }
    }

    static String stripFileScheme(String path) {
        return path.startsWith("file://") ? path.substring("file://".length()) : path;
    }

    /** "photo.jpg" → "photo (2).jpg" when taken (legacy storage only; MediaStore renames by itself). */
    static File uniqueFile(File dir, String name) {
        File f = new File(dir, name);
        int dot = name.lastIndexOf('.');
        String stem = dot > 0 ? name.substring(0, dot) : name;
        String ext = dot > 0 ? name.substring(dot) : "";
        for (int i = 2; f.exists(); i++) f = new File(dir, stem + " (" + i + ")" + ext);
        return f;
    }
}
