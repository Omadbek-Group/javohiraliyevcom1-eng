import { ApiError, WAKE_TIMEOUT_MS, apiRequest, apiUpload } from '../../core/api';
import type { RoomScanResult } from '../../core/model';

/** Client for /api/scan (backend/app/routers/scan.py). */

export type ReferenceKind = 'ceiling_height' | 'room_length' | 'room_width';
export type JobState = 'uploading' | 'queued' | 'processing' | 'done' | 'failed' | 'cancelled';
export type StageStatus = 'pending' | 'running' | 'done' | 'failed' | 'skipped';

export interface ScanCapabilities {
  engine: { available: boolean; reason: string | null };
  limits: { maxVideoBytes: number; chunkBytes: number; minDurationS: number; maxDurationS: number; extensions: string[] };
  retentionHours: number;
}

export interface ScanJob {
  id: string;
  state: JobState;
  fileName: string;
  size: number;
  received: number;
  stages: { key: string; status: StageStatus; progress: number }[];
  error: { code: string; stage?: string | null } | null;
}

export const TERMINAL: readonly JobState[] = ['done', 'failed', 'cancelled'];

export const fetchCapabilities = (signal?: AbortSignal) => apiRequest<ScanCapabilities>('/api/scan/capabilities', { timeoutMs: WAKE_TIMEOUT_MS, signal });
export const fetchJob = (id: string, signal?: AbortSignal) => apiRequest<ScanJob>(`/api/scan/jobs/${encodeURIComponent(id)}`, { signal });
export const cancelJob = (id: string) => apiRequest<ScanJob>(`/api/scan/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST' });
export const fetchResult = (id: string) => apiRequest<RoomScanResult>(`/api/scan/jobs/${encodeURIComponent(id)}/result`);

/** Creates a job and uploads the video in chunks; progress is real bytes sent / total. */
export async function uploadScan(
  file: File,
  reference: { kind: ReferenceKind; meters: number },
  chunkBytes: number,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<ScanJob> {
  let job = await apiRequest<ScanJob>('/api/scan/jobs', { body: { fileName: file.name, size: file.size, mimeType: file.type, reference }, signal });
  for (let offset = 0; offset < file.size; offset += chunkBytes) {
    const part = file.slice(offset, offset + chunkBytes);
    const form = new FormData();
    form.append('offset', String(offset));
    form.append('chunk', part, file.name);
    job = await apiUpload<ScanJob>(`/api/scan/jobs/${encodeURIComponent(job.id)}/chunks`, form, {
      signal,
      onProgress: (f) => onProgress((offset + f * part.size) / file.size),
    });
  }
  return job;
}

/** Backend error code from `detail.code` (scan router) or null. */
export function scanErrorCode(e: unknown): string | null {
  if (!(e instanceof ApiError) || !e.detail || typeof e.detail !== 'object') return null;
  const code = (e.detail as { code?: unknown }).code;
  return typeof code === 'string' ? code : null;
}
