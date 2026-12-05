import { openDB, type IDBPDatabase } from 'idb';

/**
 * Thumbnail cache: memory map + a small IndexedDB database of this feature (not part of backups —
 * everything in it can be regenerated). Bump THUMB_VERSION when models or textures change visually.
 */
export const THUMB_VERSION = 4;
const DB_NAME = 'usta360-library-cache';
const STORE = 'thumbs';

const memory = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
let dbPromise: Promise<IDBPDatabase | null> | null = null;

function db(): Promise<IDBPDatabase | null> {
  if (!dbPromise) {
    dbPromise =
      typeof indexedDB === 'undefined'
        ? Promise.resolve(null)
        : openDB(DB_NAME, 1, { upgrade: (d) => void d.createObjectStore(STORE) })
            .then(async (d) => {
              // drop thumbnails rendered by older model/texture versions
              const stale = (await d.getAllKeys(STORE)).filter((k) => !String(k).endsWith(`:v${THUMB_VERSION}`));
              await Promise.all(stale.map((k) => d.delete(STORE, k)));
              return d;
            })
            .catch(() => null);
  }
  return dbPromise;
}

async function readStored(key: string): Promise<string | null> {
  try {
    const d = await db();
    const v: unknown = d ? await d.get(STORE, key) : null;
    return typeof v === 'string' && v.startsWith('data:image/') ? v : null;
  } catch {
    return null; // a broken cache only costs a re-render
  }
}

async function writeStored(key: string, value: string): Promise<void> {
  try {
    const d = await db();
    await d?.put(STORE, value, key);
  } catch {
    /* quota / private mode: the in-memory copy still serves this session */
  }
}

/** Returns the cached data URL for `key`, or renders it once (concurrent callers share the render). */
export function cachedThumbnail(kind: 'material' | 'furniture', id: string, render: () => Promise<string>): Promise<string> {
  const key = `${kind}:${id}:v${THUMB_VERSION}`;
  const hit = memory.get(key);
  if (hit) return Promise.resolve(hit);
  const running = inflight.get(key);
  if (running) return running;
  const p = (async () => {
    const stored = await readStored(key);
    if (stored) return stored;
    const url = await render();
    void writeStored(key, url);
    return url;
  })()
    .then((url) => {
      memory.set(key, url);
      return url;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export function clearThumbnailMemory(): void {
  memory.clear();
}
