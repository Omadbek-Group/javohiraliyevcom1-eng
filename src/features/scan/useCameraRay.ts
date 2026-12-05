import { useEffect, useRef, useState } from 'react';
import { startNativeOrientation } from '../../core/native';
import { averageRay, cameraRay, type Vec3 } from './quick';

const SMOOTH_SAMPLES = 8;
const LIVE_REFRESH_MS = 100;
const SENSOR_WAIT_MS = 2500;

export type SensorState = 'waiting' | 'ok' | 'none';

export interface CameraRay {
  /** Smoothed ray for the live readout (refreshed ~10×/s). */
  live: Vec3 | null;
  sensors: SensorState;
  /** False on tilt-only phones: the ray's horizontal direction is meaningless. */
  heading: boolean;
  /** Smoothed ray right now (for taps). */
  read: () => Vec3 | null;
}

/**
 * Browser fallback. Locks to the first event type that delivers angles, so every corner of one scan shares the same
 * heading reference (gyro-relative vs. compass-absolute).
 */
function listenWeb(push: (r: Vec3) => void): () => void {
  let source: string | null = null;
  const onEvent = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    source ??= e.type;
    if (e.type === source) push(cameraRay(e.alpha, e.beta, e.gamma));
  };
  const events = ['deviceorientation', 'deviceorientationabsolute'] as const;
  events.forEach((n) => window.addEventListener(n, onEvent as EventListener));
  return () => events.forEach((n) => window.removeEventListener(n, onEvent as EventListener));
}

/** Camera ray from native Android sensors (gyro → compass → tilt only), else from the browser's DeviceOrientation. */
export function useCameraRay(active: boolean): CameraRay {
  const samples = useRef<Vec3[]>([]);
  const [live, setLive] = useState<Vec3 | null>(null);
  const [sensors, setSensors] = useState<SensorState>('waiting');
  const [heading, setHeading] = useState(true);

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let stop: (() => void) | null = null;
    const push = (r: Vec3) => {
      samples.current = [...samples.current.slice(1 - SMOOTH_SAMPLES), r];
    };
    void startNativeOrientation(push).then((native) => {
      if (disposed) return native?.stop();
      if (native && native.source !== 'none') {
        stop = native.stop;
        setHeading(native.heading);
        return;
      }
      native?.stop();
      stop = listenWeb(push);
    });
    const tick = setInterval(() => setLive(averageRay(samples.current)), LIVE_REFRESH_MS);
    const giveUp = setTimeout(() => setSensors(samples.current.length ? 'ok' : 'none'), SENSOR_WAIT_MS);
    return () => {
      disposed = true;
      stop?.();
      clearInterval(tick);
      clearTimeout(giveUp);
      samples.current = [];
    };
  }, [active]);

  return { live, sensors: live ? 'ok' : sensors, heading, read: () => averageRay(samples.current) };
}
