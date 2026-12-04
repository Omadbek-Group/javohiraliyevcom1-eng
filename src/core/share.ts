import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { saveBlob, safeFileName, writeCacheFile } from './files';

export type ShareOutcome = 'shared' | 'saved' | 'cancelled';

const isCancel = (e: unknown): boolean => {
  const msg = e instanceof Error ? e.message : String(e);
  return /cancel|abort/i.test(msg);
};

/** Shares plain text / a link via the system share sheet (web: Web Share API or clipboard). */
export async function shareText(text: string, title?: string, url?: string): Promise<ShareOutcome> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title, text, url, dialogTitle: title });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return 'shared';
    }
    await navigator.clipboard.writeText([text, url].filter(Boolean).join('\n'));
    return 'saved';
  } catch (e) {
    if (isCancel(e)) return 'cancelled';
    throw e;
  }
}

/**
 * Shares a generated file (PDF, XLSX, MP4, PNG). Native: cache file + share sheet.
 * Web: Web Share with files when supported, otherwise downloads the file ('saved').
 */
export async function shareFile(blob: Blob, filename: string, title?: string): Promise<ShareOutcome> {
  const name = safeFileName(filename);
  try {
    if (Capacitor.isNativePlatform()) {
      const uri = await writeCacheFile(blob, name);
      await Share.share({ title, files: [uri], dialogTitle: title });
      return 'shared';
    }
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return 'shared';
    }
    await saveBlob(blob, name);
    return 'saved';
  } catch (e) {
    if (isCancel(e)) return 'cancelled';
    throw e;
  }
}
