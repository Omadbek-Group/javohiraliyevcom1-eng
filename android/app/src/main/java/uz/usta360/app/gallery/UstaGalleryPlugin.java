package uz.usta360.app.gallery;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * JS bridge "UstaGallery": saves an image/video into the phone gallery (Pictures/USTA360, Movies/USTA360).
 * Android 10+: MediaStore with scoped storage, no permission. Android 7-9: WRITE_EXTERNAL_STORAGE
 * (declared with maxSdkVersion 28) is requested at the moment of saving.
 */
@CapacitorPlugin(
    name = "UstaGallery",
    permissions = { @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = UstaGalleryPlugin.STORAGE) }
)
public class UstaGalleryPlugin extends Plugin {

    static final String STORAGE = "storage";
    private static final String FOLDER = "USTA360";

    @PluginMethod
    public void saveToGallery(PluginCall call) {
        String error = GalleryRequest.validate(call.getString("base64"), call.getString("path"), call.getString("mimeType"), call.getString("kind"));
        if (error != null) {
            call.reject(error, "invalid_input");
            return;
        }
        boolean legacy = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q;
        if (legacy && getPermissionState(STORAGE) != PermissionState.GRANTED) {
            requestPermissionForAlias(STORAGE, call, "onStoragePermission");
            return;
        }
        save(call);
    }

    @PermissionCallback
    private void onStoragePermission(PluginCall call) {
        if (getPermissionState(STORAGE) == PermissionState.GRANTED) save(call);
        else call.reject("Storage permission denied", "permission_denied");
    }

    private void save(PluginCall call) {
        boolean video = "video".equals(call.getString("kind"));
        String mime = call.getString("mimeType");
        String name = GalleryRequest.safeName(call.getString("filename", ""), mime);
        try (InputStream in = openSource(call)) {
            Uri uri = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? saveScoped(in, name, mime, video) : saveLegacy(in, name, mime, video);
            JSObject r = new JSObject();
            r.put("uri", uri.toString());
            call.resolve(r);
        } catch (SecurityException e) {
            call.reject("Path is outside the app storage", "invalid_input");
        } catch (IOException | IllegalArgumentException e) {
            call.reject("Could not save to gallery", "save_failed");
        }
    }

    /** Source bytes: base64 from JS, or a file inside this app's own storage (never an arbitrary path). */
    private InputStream openSource(PluginCall call) throws IOException {
        String base64 = call.getString("base64");
        if (base64 != null && !base64.isEmpty()) return new ByteArrayInputStream(Base64.decode(base64, Base64.DEFAULT));
        File file = new File(GalleryRequest.stripFileScheme(call.getString("path")));
        String canonical = file.getCanonicalPath();
        if (!isAppFile(canonical)) throw new SecurityException("outside app storage");
        return new FileInputStream(file);
    }

    private boolean isAppFile(String canonicalPath) throws IOException {
        File[] roots = { getContext().getCacheDir(), getContext().getFilesDir(), getContext().getExternalCacheDir(), getContext().getExternalFilesDir(null) };
        for (File root : roots) {
            if (root != null && canonicalPath.startsWith(root.getCanonicalPath() + File.separator)) return true;
        }
        return false;
    }

    private Uri saveScoped(InputStream in, String name, String mime, boolean video) throws IOException {
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = video
            ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            : MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, (video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES) + "/" + FOLDER);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = resolver.insert(collection, values);
        if (uri == null) throw new IOException("MediaStore insert failed");
        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) throw new IOException("No output stream");
            copy(in, out);
        } catch (IOException e) {
            resolver.delete(uri, null, null); // no half-written entries in the gallery
            throw e;
        }
        ContentValues done = new ContentValues();
        done.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(uri, done, null, null);
        return uri;
    }

    @SuppressWarnings("deprecation")
    private Uri saveLegacy(InputStream in, String name, String mime, boolean video) throws IOException {
        File base = Environment.getExternalStoragePublicDirectory(video ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_PICTURES);
        File dir = new File(base, FOLDER);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Cannot create " + dir);
        File file = GalleryRequest.uniqueFile(dir, name);
        try (OutputStream out = new FileOutputStream(file)) {
            copy(in, out);
        } catch (IOException e) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
            throw e;
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { file.getAbsolutePath() }, new String[] { mime }, null);
        return Uri.fromFile(file);
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[64 * 1024];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
    }
}
