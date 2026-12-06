import { Capacitor, registerPlugin } from '@capacitor/core';
import { saveBlob, blobToBase64, type SavedFile } from './files';

/**
 * Bridges to custom Android plugins implemented by the native agent (android/app/src/main/java/...).
 * Web / unimplemented fallbacks are honest: they report "unavailable" — never fake measurements.
 */

/* ------------------------------------------------------------------ Aqlli metr (ARCore measure) */

export type ArSupport = 'supported' | 'unsupported' | 'needs_install' | 'unknown';
export type MeasureMode = 'distance' | 'polyline' | 'area' | 'height' | 'room';
/** 'scan' = live room scanner (Smart Scan): room flow + doors/windows; only the scan feature starts it. */
export type NativeMode = MeasureMode | 'scan';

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
  trackingQuality?: 'good' | 'fair' | 'poor';
  /** 'scan' only: doors / windows marked on the walls (edge i = floor corner i → i+1, offset = center along it). */
  openings?: { edgeIndex: number; kind: 'door' | 'window'; offset: number; width: number; height: number; sillHeight: number }[];
}

/** Texts of the native AR screen (keys as MeasureOptions.label reads them) and the app language. */
export interface MeasureScreenTexts {
  lang: string;
  labels: Record<string, string>;
}

export interface MeasureAvailability {
  available: boolean;
  ar: ArSupport;
  reason?: string;
}

interface UstaMeasurePlugin {
  isAvailable(): Promise<MeasureAvailability>;
  /** Opens the full-screen native AR measuring activity; resolves when the user finishes. Rejects with code 'cancelled'. */
  startMeasure(options: { mode: NativeMode; units: 'metric' | 'imperial' } & Partial<MeasureScreenTexts>): Promise<NativeMeasureResult>;
  /** Prompts Google Play Services for AR install/update when ar === 'needs_install'. */
  installArCore(): Promise<{ ar: ArSupport }>;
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

export async function startNativeMeasure(mode: NativeMode, units: 'metric' | 'imperial', texts?: MeasureScreenTexts): Promise<NativeMeasureResult | null> {
  try {
    return await UstaMeasure.startMeasure({ mode, units, ...texts });
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === 'cancelled') return null;
    throw e;
  }
}

export const installArCore = (): Promise<{ ar: ArSupport }> => UstaMeasure.installArCore();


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
