import { base64ToBlob, blobToBase64 } from '../files';
import { getSettings, sanitizeSettings, settingsStore } from '../settings';
import { DB_VERSION, getDB, STORE_NAMES } from './db';
import { ALL_REPOS } from './repos';
import type { StoreName } from './types';

export const BACKUP_FORMAT = 'usta360-backup';
export const BACKUP_FORMAT_VERSION = 1;

interface EncodedBlob {
  __blob__: { type: string; data: string };
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  dbVersion: number;
  exportedAt: number;
  settings: unknown;
  stores: Partial<Record<StoreName, unknown[]>>;
}

export interface BackupSummary {
  counts: Record<StoreName, number>;
  exportedAt: number;
}

export class BackupError extends Error {
  constructor(readonly code: 'invalid_json' | 'wrong_format' | 'newer_version' | 'invalid_record' | 'write_failed', detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'BackupError';
  }
}

async function encode(value: unknown): Promise<unknown> {
  if (value instanceof Blob) return { __blob__: { type: value.type, data: await blobToBase64(value) } } satisfies EncodedBlob;
  if (Array.isArray(value)) return Promise.all(value.map(encode));
  if (value && typeof value === 'object') {
    const entries = await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await encode(v)] as const));
    return Object.fromEntries(entries);
  }
  return value;
}

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === 'object') {
    const b = (value as Partial<EncodedBlob>).__blob__;
    if (b && typeof b.data === 'string') return base64ToBlob(b.data, typeof b.type === 'string' ? b.type : '');
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decode(v)]));
  }
  return value;
}

/** Full backup of every store (blobs as base64) + settings, as a JSON Blob ready for saveBlob/shareFile. */
export async function exportBackup(): Promise<{ blob: Blob; summary: BackupSummary }> {
  const db = await getDB();
  const stores: Partial<Record<StoreName, unknown[]>> = {};
  const counts = {} as Record<StoreName, number>;
  for (const name of STORE_NAMES) {
    const rows = await db.getAll(name as never);
    stores[name] = (await encode(rows)) as unknown[];
    counts[name] = rows.length;
  }
  const exportedAt = Date.now();
  const file: BackupFile = { format: BACKUP_FORMAT, formatVersion: BACKUP_FORMAT_VERSION, dbVersion: DB_VERSION, exportedAt, settings: getSettings(), stores };
  return { blob: new Blob([JSON.stringify(file)], { type: 'application/json' }), summary: { counts, exportedAt } };
}

/** Validates a parsed backup without writing anything. */
export function validateBackup(raw: unknown): BackupFile {
  if (!raw || typeof raw !== 'object') throw new BackupError('wrong_format');
  const f = raw as Partial<BackupFile>;
  if (f.format !== BACKUP_FORMAT || typeof f.formatVersion !== 'number') throw new BackupError('wrong_format');
  if (f.formatVersion > BACKUP_FORMAT_VERSION || typeof f.dbVersion !== 'number' || f.dbVersion > DB_VERSION) throw new BackupError('newer_version');
  if (!f.stores || typeof f.stores !== 'object') throw new BackupError('wrong_format');
  for (const [name, rows] of Object.entries(f.stores)) {
    if (!(STORE_NAMES as readonly string[]).includes(name)) throw new BackupError('wrong_format', `unknown store ${name}`);
    if (!Array.isArray(rows)) throw new BackupError('invalid_record', name);
    for (const r of rows) {
      const rec = r as { id?: unknown; createdAt?: unknown; updatedAt?: unknown };
      if (!rec || typeof rec.id !== 'string' || typeof rec.createdAt !== 'number' || typeof rec.updatedAt !== 'number') {
        throw new BackupError('invalid_record', name);
      }
    }
  }
  return f as BackupFile;
}

/**
 * Replaces ALL local data with the backup (single transaction: all-or-nothing).
 * Callers must confirm with the user first (destructive).
 */
export async function restoreBackup(file: Blob, opts: { restoreSettings?: boolean } = {}): Promise<BackupSummary> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new BackupError('invalid_json');
  }
  const backup = validateBackup(parsed);
  const db = await getDB();
  const counts = {} as Record<StoreName, number>;
  try {
    const tx = db.transaction([...STORE_NAMES] as never[], 'readwrite');
    for (const name of STORE_NAMES) {
      const store = tx.objectStore(name as never);
      await store.clear();
      const rows = (backup.stores[name] ?? []).map(decode);
      for (const row of rows) await store.put(row as never);
      counts[name] = rows.length;
    }
    await tx.done;
  } catch (e) {
    throw new BackupError('write_failed', e instanceof Error ? e.message : String(e));
  }
  if (opts.restoreSettings !== false && backup.settings) settingsStore.set(sanitizeSettings(backup.settings, getSettings()));
  ALL_REPOS.forEach((r) => r.notify());
  return { counts, exportedAt: backup.exportedAt };
}
