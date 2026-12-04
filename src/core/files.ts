import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

export const APP_FOLDER = 'USTA360';

export interface SavedFile {
  /** Native file URI (file://…) or null on web. */
  uri: string | null;
  /** Human-readable location to show in a toast, e.g. "Documents/USTA360/smeta.pdf". */
  displayPath: string;
}

/** Strips characters Android/Windows reject; keeps Cyrillic and Uzbek letters. */
export function safeFileName(name: string, fallback = 'usta360'): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  return cleaned || fallback;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < buf.length; i += CHUNK) binary += String.fromCharCode(...buf.subarray(i, i + CHUNK));
  return btoa(binary);
}

export function base64ToBlob(base64: string, type: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

function browserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/**
 * Saves a file where the user can find it: Android → Documents/USTA360/<name>; web → browser download.
 * Throws an Error with a user-presentable cause on failure (callers show a toast).
 */
export async function saveBlob(blob: Blob, filename: string): Promise<SavedFile> {
  const name = safeFileName(filename);
  if (!Capacitor.isNativePlatform()) {
    browserDownload(blob, name);
    return { uri: null, displayPath: name };
  }
  const data = await blobToBase64(blob);
  const path = `${APP_FOLDER}/${Date.now().toString(36)}-${name}`;
  const res = await Filesystem.writeFile({ path, data, directory: Directory.Documents, recursive: true });
  return { uri: res.uri, displayPath: `Documents/${path}` };
}

/** Writes to the app cache (used for sharing). Returns the native URI. */
export async function writeCacheFile(blob: Blob, filename: string): Promise<string> {
  const data = await blobToBase64(blob);
  const res = await Filesystem.writeFile({
    path: `share/${safeFileName(filename)}`,
    data,
    directory: Directory.Cache,
    recursive: true,
  });
  return res.uri;
}

/** Opens the system file picker (web input; works in the Android WebView). Resolves null when cancelled. */
export function pickFile(accept: string, opts: { capture?: 'user' | 'environment' } = {}): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    if (opts.capture) input.setAttribute('capture', opts.capture);
    input.style.display = 'none';
    let settled = false;
    const done = (f: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(f);
    };
    input.addEventListener('change', () => done(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => done(null));
    document.body.appendChild(input);
    input.click();
  });
}

export function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('read failed'));
    r.readAsDataURL(blob);
  });
}
