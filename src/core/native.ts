import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { saveBlob, blobToBase64, type SavedFile } from './files';

/**
 * Bridges to custom Android plugins implemented by the native agent (android/app/src/main/java/...).
 * Web / unimplemented fallbacks are honest: they report "unavailable" — never fake measurements.
 */

/* ------------------------------------------------------------------ Aqlli metr (ARCore measure) */

export type ArSupport = 'supported' | 'unsupported' | 'needs_install' | 'unknown';
export type MeasureMode = 'distance' | 'polyline' | 'area' | 'height' | 'room';

export interface MeasurePoint3 {
  x: number;
  y: number;
  z: number;
}

export interface MeasureSegment {
  from: number; // index into points
  to: number;
  lengthM: number;
}

export interface NativeMeasureResult {
  mode: MeasureMode;
  points: MeasurePoint3[];
  segments: MeasureSegment[];
  /** Closed polygon area on the detected plane (area/room modes). */
  areaM2: number | null;
  /** Vertical height (height/room modes). */
  heightM: number | null;
  /** ARCore-reported estimate of error in meters, if known. */
  accuracyM: number | null;
  /** JPEG snapshot of the AR view with overlays (base64, no data: prefix) if captured. */
  snapshotBase64: string | null;
}

export interface MeasureAvailability {
  available: boolean;
  ar: ArSupport;
  reason?: string;
}

interface UstaMeasurePlugin {
  isAvailable(): Promise<MeasureAvailability>;
  /** Opens the full-screen native AR measuring activity; resolves when the user finishes. Rejects with code 'cancelled'. */
  startMeasure(options: { mode: MeasureMode; units: 'metric' | 'imperial' }): Promise<NativeMeasureResult>;
  /** Prompts Google Play Services for AR install/update when ar === 'needs_install'. */
  installArCore(): Promise<{ ar: ArSupport }>;
  /** Starts native sensor fusion; "orientation" events carry the camera ray (x east, y north, z up). */
  startOrientation(): Promise<{ source: string; heading: boolean }>;
  stopOrientation(): Promise<void>;
  addListener(event: 'orientation', cb: (ray: { x: number; y: number; z: number }) => void): Promise<PluginListenerHandle>;
}

interface UstaGalleryPlugin {
  /** Inserts into MediaStore (Pictures/USTA360 or Movies/USTA360) so it appears in the gallery. */
  saveToGallery(options: { base64: string; filename: string; mimeType: string; kind: 'image' | 'video' }): Promise<{ uri: string }>;
}

const UstaMeasure = registerPlugin<UstaMeasurePlugin>('UstaMeasure');
const UstaGallery = registerPlugin<UstaGalleryPlugin>('UstaGallery');

export const isNative = (): boolean => Capacitor.isNativePlatform();

/** Whether AR measuring can run here. Web and devices without ARCore → available:false (manual mode). */
export async function getMeasureAvailability(): Promise<MeasureAvailability> {
  if (!isNative() || !Capacitor.isPluginAvailable('UstaMeasure')) return { available: false, ar: 'unsupported', reason: 'not_native' };
  try {
    return await UstaMeasure.isAvailable();
  } catch (e) {
    return { available: false, ar: 'unknown', reason: e instanceof Error ? e.message : 'error' };
  }
}

export async function startNativeMeasure(mode: MeasureMode, units: 'metric' | 'imperial'): Promise<NativeMeasureResult | null> {
  try {
    return await UstaMeasure.startMeasure({ mode, units });
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'cancelled') return null;
    throw e;
  }
}

export const installArCore = (): Promise<{ ar: ArSupport }> => UstaMeasure.installArCore();

export interface OrientationStream {
  source: string;
  /** False when only the accelerometer exists: tilt is known, the compass direction is not. */
  heading: boolean;
  stop: () => void;
}

/** Native camera-ray stream for the quick room scanner; null on web / old builds without the method. */
export async function startNativeOrientation(onRay: (ray: { x: number; y: number; z: number }) => void): Promise<OrientationStream | null> {
  if (!isNative() || !Capacitor.isPluginAvailable('UstaMeasure')) return null;
  const handle = await UstaMeasure.addListener('orientation', onRay);
  try {
    const { source, heading } = await UstaMeasure.startOrientation();
    return { source, heading, stop: () => void handle.remove().then(() => UstaMeasure.stopOrientation()) };
  } catch {
    void handle.remove();
    return null;
  }
}

/* ------------------------------------------------------------------ gallery */

/**
 * Saves an image/video so it shows up in the phone gallery.
 * Falls back to Documents/USTA360 (native without plugin) or a browser download (web).
 */
export async function saveToGallery(blob: Blob, filename: string, kind: 'image' | 'video'): Promise<SavedFile & { inGallery: boolean }> {
  if (isNative() && Capacitor.isPluginAvailable('UstaGallery')) {
    const base64 = await blobToBase64(blob);
    const { uri } = await UstaGallery.saveToGallery({ base64, filename, mimeType: blob.type || (kind === 'video' ? 'video/mp4' : 'image/png'), kind });
    return { uri, displayPath: `${kind === 'video' ? 'Movies' : 'Pictures'}/USTA360/${filename}`, inGallery: true };
  }
  const saved = await saveBlob(blob, filename);
  return { ...saved, inGallery: false };
}
