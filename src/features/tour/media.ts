import { mediaRepo, type MediaItem, type MediaKind } from '../../core/db';
import { common, translate } from '../../core/i18n';

const THUMB_EDGE = 320;

/** Small JPEG data URL for list previews; null if the browser cannot decode the source. */
export async function makeThumbnail(source: Blob | HTMLCanvasElement): Promise<string | null> {
  try {
    let bitmap: ImageBitmap | null = null;
    let w: number;
    let h: number;
    if (source instanceof Blob) {
      bitmap = await createImageBitmap(source);
      w = bitmap.width;
      h = bitmap.height;
    } else {
      w = source.width;
      h = source.height;
    }
    const k = Math.min(1, THUMB_EDGE / Math.max(w, h, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * k));
    canvas.height = Math.max(1, Math.round(h * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(bitmap ?? (source as HTMLCanvasElement), 0, 0, canvas.width, canvas.height);
    bitmap?.close();
    return canvas.toDataURL('image/jpeg', 0.8);
  } catch {
    return null;
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "usta360-<kind>-YYYYMMDD-HHMMSS.<ext>" (local time). */
export function mediaFileName(kind: MediaKind, ext: string, now = new Date()): string {
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `usta360-${kind}-${stamp}.${ext}`;
}

export interface SaveMediaInput {
  projectId: string | null;
  kind: MediaKind;
  blob: Blob;
  ext: string;
  width: number;
  height: number;
  durationSec?: number;
  thumbnail?: string | null;
}

/** Stores a tour capture in the app's media library (IndexedDB). */
export async function saveTourMedia(input: SaveMediaInput): Promise<MediaItem> {
  const thumbnail = input.thumbnail !== undefined ? input.thumbnail : input.blob.type.startsWith('image/') ? await makeThumbnail(input.blob) : null;
  return mediaRepo.create({
    projectId: input.projectId,
    kind: input.kind,
    source: 'tour',
    name: mediaFileName(input.kind, input.ext),
    mimeType: input.blob.type,
    size: input.blob.size,
    blob: input.blob,
    width: input.width,
    height: input.height,
    durationSec: input.durationSec,
    thumbnail,
  });
}

/** Localized message for storage failures (quota is the common one on phones). */
export function storageErrorMessage(e: unknown): string {
  const name = e instanceof Error || e instanceof DOMException ? e.name : '';
  return translate(common, name === 'QuotaExceededError' ? 'error.quota' : 'error.storage');
}

export const extensionFor = (mime: string): string => (mime.includes('mp4') ? 'mp4' : mime.includes('webm') ? 'webm' : mime.includes('png') ? 'png' : 'jpg');
