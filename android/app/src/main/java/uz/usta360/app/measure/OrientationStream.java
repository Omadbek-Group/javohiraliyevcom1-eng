package uz.usta360.app.measure;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;

/**
 * Direction the back camera looks, in world coordinates (x east, y north, z up), for the quick room scanner.
 * WebView's DeviceOrientation needs a gyroscope on many phones, so this falls back step by step:
 * game rotation vector (gyro) → rotation vector → accelerometer + magnetometer → accelerometer only (tilt, no heading).
 */
final class OrientationStream implements SensorEventListener {

    interface Sink {
        void onRay(double x, double y, double z);
    }

    static final String GAME = "game_rotation";
    static final String ROTATION = "rotation";
    static final String ACCEL_MAG = "accel_mag";
    static final String ACCEL = "accel";
    static final String NONE = "none";

    private static final long MIN_INTERVAL_MS = 33; // ~30 updates/s is plenty for a crosshair
    private static final float LOW_PASS = 0.15f; // smooths raw accelerometer/magnetometer noise

    private final SensorManager manager;
    private final Sink sink;
    private final float[] rotation = new float[9];
    private float[] gravity;
    private float[] geomagnetic;
    private long lastEmit;
    private String source = NONE;

    OrientationStream(Context context, Sink sink) {
        this.manager = (SensorManager) context.getSystemService(Context.SENSOR_SERVICE);
        this.sink = sink;
    }

    /** Starts the best available sensor set and returns its name (NONE when nothing usable exists). */
    String start() {
        stop();
        if (manager == null) return NONE;
        Sensor game = manager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR);
        Sensor rot = manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        Sensor acc = manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        Sensor mag = manager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        if (game != null && register(game)) source = GAME;
        else if (rot != null && register(rot)) source = ROTATION;
        else if (acc != null && mag != null && register(acc) && register(mag)) source = ACCEL_MAG;
        else if (acc != null && register(acc)) source = ACCEL;
        else source = NONE;
        return source;
    }

    void stop() {
        if (manager != null) manager.unregisterListener(this);
        gravity = null;
        geomagnetic = null;
        source = NONE;
    }

    static boolean hasHeading(String source) {
        return GAME.equals(source) || ROTATION.equals(source) || ACCEL_MAG.equals(source);
    }

    private boolean register(Sensor s) {
        return manager.registerListener(this, s, SensorManager.SENSOR_DELAY_GAME);
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        int type = e.sensor.getType();
        if (type == Sensor.TYPE_GAME_ROTATION_VECTOR || type == Sensor.TYPE_ROTATION_VECTOR) {
            SensorManager.getRotationMatrixFromVector(rotation, e.values);
            emitFromRotation();
            return;
        }
        if (type == Sensor.TYPE_ACCELEROMETER) gravity = lowPass(e.values, gravity);
        else if (type == Sensor.TYPE_MAGNETIC_FIELD) geomagnetic = lowPass(e.values, geomagnetic);
        if (gravity == null) return;
        if (ACCEL_MAG.equals(source)) {
            if (geomagnetic != null && SensorManager.getRotationMatrix(rotation, null, gravity, geomagnetic)) emitFromRotation();
            return;
        }
        // tilt only: "up" in device coordinates is the normalized gravity reaction; heading is unknown (reported as north)
        double n = Math.sqrt(gravity[0] * gravity[0] + gravity[1] * gravity[1] + gravity[2] * gravity[2]);
        if (n == 0) return;
        double z = -gravity[2] / n;
        emit(0, Math.sqrt(Math.max(0, 1 - z * z)), z);
    }

    /** Camera looks along device −Z; the third column of R is device +Z in world coordinates. */
    private void emitFromRotation() {
        emit(-rotation[2], -rotation[5], -rotation[8]);
    }

    private void emit(double x, double y, double z) {
        long now = SystemClock.elapsedRealtime();
        if (now - lastEmit < MIN_INTERVAL_MS) return;
        lastEmit = now;
        sink.onRay(x, y, z);
    }

    private static float[] lowPass(float[] in, float[] prev) {
        if (prev == null) return in.clone();
        float[] out = new float[in.length];
        for (int i = 0; i < in.length; i++) out[i] = prev[i] + LOW_PASS * (in[i] - prev[i]);
        return out;
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // accuracy changes need no action; the UI tells the user to keep still
    }
}
