import { MAX_UPLOAD_BYTES } from '../types';

/**
 * On-device photo preparation before upload: decode, downscale to MAX_EDGE, re-encode as JPEG.
 * Keeps uploads small on slow mobile networks and strips EXIF (location) metadata as a side effect.
 */

export const MAX_EDGE = 1536;
export const MAX_SOURCE_BYTES = 40 * 1024 * 1024;
const QUALITIES = [0.86, 0.78, 0.68] as const;

export type PrepareError = 'not_image' | 'source_too_large' | 'decode_failed' | 'too_large';

export class PrepareImageError extends Error {
  constructor(readonly code: PrepareError) {
    super(code);
    this.name = 'PrepareImageError';
  }
}

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
}

/** Target size that fits inside maxEdge×maxEdge keeping the aspect ratio (never upscales). */
export function fitWithin(width: number, height: number, maxEdge = MAX_EDGE): { width: number; height: number } {
  if (!(width > 0 && height > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      /* fall back to <img> decoding (older WebViews, HEIC handled by the OS picker) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const toBlob = (canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

export async function prepareImage(file: Blob): Promise<PreparedImage> {
  if (!file.type.startsWith('image/')) throw new PrepareImageError('not_image');
  if (file.size > MAX_SOURCE_BYTES) throw new PrepareImageError('source_too_large');
  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await decode(file);
  } catch {
    throw new PrepareImageError('decode_failed');
  }
  const srcW = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const srcH = 'naturalHeight' in source ? source.naturalHeight : source.height;
  const { width, height } = fitWithin(srcW, srcH);
  if (!width || !height) throw new PrepareImageError('decode_failed');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PrepareImageError('decode_failed');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  if ('close' in source) source.close();
  try {
    for (const q of QUALITIES) {
      const blob = await toBlob(canvas, q);
      if (blob && blob.size <= MAX_UPLOAD_BYTES) return { blob, width, height };
    }
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
  throw new PrepareImageError('too_large');
}
