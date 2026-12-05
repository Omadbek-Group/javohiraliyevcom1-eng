package uz.usta360.app.measure;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.ar.core.ArCoreApk;
import com.google.ar.core.exceptions.UnavailableDeviceNotCompatibleException;
import com.google.ar.core.exceptions.UnavailableUserDeclinedInstallationException;
import java.io.File;
import java.io.IOException;
import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.InputStream;
import java.util.Locale;
import org.json.JSONException;

/**
 * JS bridge "UstaMeasure" (src/core/native.ts): ARCore availability, install flow and the native measuring screen.
 * The camera permission is requested only when the user starts measuring.
 */
@CapacitorPlugin(name = "UstaMeasure", permissions = { @Permission(strings = { Manifest.permission.CAMERA }, alias = UstaMeasurePlugin.CAMERA) })
public class UstaMeasurePlugin extends Plugin {

    static final String CAMERA = "camera";
    /** ArCoreApk answers "checking" for a moment after app start; poll briefly instead of reporting unknown. */
    private static final int AVAILABILITY_RETRIES = 15;
    private static final long AVAILABILITY_RETRY_MS = 200;

    private final Handler main = new Handler(Looper.getMainLooper());
    private OrientationStream orientation;

    /** Streams "orientation" events {x, y, z} (camera ray, world frame) until stopOrientation. */
    @PluginMethod
    public void startOrientation(PluginCall call) {
        if (orientation == null) {
            orientation = new OrientationStream(getContext(), (x, y, z) -> {
                JSObject ray = new JSObject();
                ray.put("x", x);
                ray.put("y", y);
                ray.put("z", z);
                notifyListeners("orientation", ray);
            });
        }
        String source = orientation.start();
        JSObject r = new JSObject();
        r.put("source", source);
        r.put("heading", OrientationStream.hasHeading(source));
        call.resolve(r);
    }

    @PluginMethod
    public void stopOrientation(PluginCall call) {
        if (orientation != null) orientation.stop();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (orientation != null) orientation.stop();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        if (!getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
            call.resolve(availability(false, "unsupported", "no_camera"));
            return;
        }
        checkAvailability(call, 0);
    }

    private void checkAvailability(PluginCall call, int attempt) {
        ArCoreApk.Availability a;
        try {
            a = ArCoreApk.getInstance().checkAvailability(getContext());
        } catch (RuntimeException e) {
            call.resolve(availability(false, "unknown", "check_failed"));
            return;
        }
        if (a.isTransient() && attempt < AVAILABILITY_RETRIES) {
            main.postDelayed(() -> checkAvailability(call, attempt + 1), AVAILABILITY_RETRY_MS);
            return;
        }
        switch (a) {
            case SUPPORTED_INSTALLED:
                call.resolve(availability(true, "supported", null));
                break;
            case SUPPORTED_APK_TOO_OLD:
            case SUPPORTED_NOT_INSTALLED:
                call.resolve(availability(false, "needs_install", null));
                break;
            case UNSUPPORTED_DEVICE_NOT_CAPABLE:
                call.resolve(availability(false, "unsupported", "device_not_capable"));
                break;
            default:
                call.resolve(availability(false, "unknown", a.name().toLowerCase(Locale.ROOT)));
        }
    }

    private static JSObject availability(boolean available, String ar, String reason) {
        JSObject r = new JSObject();
        r.put("available", available);
        r.put("ar", ar);
        if (reason != null) r.put("reason", reason);
        return r;
    }

    /** Opens the Google Play Services for AR install/update prompt. JS re-checks availability when the app resumes. */
    @PluginMethod
    public void installArCore(PluginCall call) {
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            try {
                ArCoreApk.InstallStatus status = ArCoreApk.getInstance().requestInstall(activity, true);
                JSObject r = new JSObject();
                r.put("ar", status == ArCoreApk.InstallStatus.INSTALLED ? "supported" : "needs_install");
                r.put("requested", status == ArCoreApk.InstallStatus.INSTALL_REQUESTED);
                call.resolve(r);
            } catch (UnavailableUserDeclinedInstallationException e) {
                call.reject("ARCore install declined", "install_declined");
            } catch (UnavailableDeviceNotCompatibleException e) {
                call.reject("Device does not support ARCore", "unsupported");
            } catch (Exception e) {
                call.reject("ARCore install failed", "install_failed");
            }
        });
    }

    @PluginMethod
    public void startMeasure(PluginCall call) {
        String mode = call.getString("mode", "");
        if (!isMode(mode)) {
            call.reject("Unknown measure mode", "invalid_mode");
            return;
        }
        if (getPermissionState(CAMERA) != PermissionState.GRANTED) {
            requestPermissionForAlias(CAMERA, call, "onCameraPermission");
            return;
        }
        launch(call);
    }

    @PermissionCallback
    private void onCameraPermission(PluginCall call) {
        if (getPermissionState(CAMERA) == PermissionState.GRANTED) launch(call);
        else call.reject("Camera permission denied", "permission_denied");
    }

    private void launch(PluginCall call) {
        Intent intent = new Intent(getContext(), MeasureActivity.class);
        intent.putExtra(MeasureActivity.EXTRA_OPTIONS, call.getData().toString());
        startActivityForResult(call, intent, "onMeasureResult");
    }

    @ActivityCallback
    private void onMeasureResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getStringExtra(MeasureActivity.EXTRA_RESULT) == null) {
            String error = data != null ? data.getStringExtra(MeasureActivity.EXTRA_ERROR) : null;
            if (error == null) call.reject("Measurement cancelled", "cancelled");
            else call.reject("Measurement failed: " + error, error);
            return;
        }
        try {
            JSObject r = new JSObject(data.getStringExtra(MeasureActivity.EXTRA_RESULT));
            r.put("snapshotBase64", readAndDelete(data.getStringExtra(MeasureActivity.EXTRA_SNAPSHOT)));
            call.resolve(r);
        } catch (JSONException e) {
            call.reject("Invalid measurement result", "invalid_result");
        }
    }

    /** Snapshot JPEG as base64 (no data: prefix); the cache file is removed afterwards. */
    private Object readAndDelete(String path) {
        if (path == null) return JSObject.NULL;
        File file = new File(path);
        try (InputStream in = new FileInputStream(file)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream((int) file.length());
            byte[] buf = new byte[16 * 1024];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (IOException | OutOfMemoryError e) {
            return JSObject.NULL;
        } finally {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    private static boolean isMode(String mode) {
        switch (mode) {
            case "distance":
            case "polyline":
            case "area":
            case "height":
            case "room":
                return true;
            default:
                return false;
        }
    }
}
