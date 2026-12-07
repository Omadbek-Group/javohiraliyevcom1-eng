import { common, translate } from './i18n';
import { isOnline } from './network';
import { getSettings } from './settings';
import { storage } from './store';

/**
 * Backend client. The base URL comes from Settings → serverUrl (empty = not configured).
 * NEVER put API keys here: secrets live only in backend/.env; the app talks to our own backend.
 */
export type ApiErrorKind = 'not_configured' | 'offline' | 'timeout' | 'server' | 'validation' | 'network' | 'aborted' | 'unauthorized';

export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status: number | null = null,
    readonly detail: unknown = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
export class NotConfiguredError extends ApiError {
  constructor() {
    super('not_configured', 'Backend server URL is not configured');
  }
}
export class OfflineError extends ApiError {
  constructor(readonly byUserSetting = false) {
    super('offline', byUserSetting ? 'Offline mode is enabled' : 'Device is offline');
  }
}
export class ServerError extends ApiError {}
export class ValidationApiError extends ApiError {}

const DEFAULT_TIMEOUT_MS = 20_000;
/** Free hosting sleeps when idle; the first request can take ~100 s while it wakes up. */
export const WAKE_TIMEOUT_MS = 120_000;
const AUTH_KEY = 'usta360.auth.v1';

/** Session token from /api/auth (masters center). Stored locally; never a third-party secret. */
export const authToken = {
  get: (): string | null => storage.read<string>(AUTH_KEY),
  set: (token: string | null): void => (token ? void storage.write(AUTH_KEY, token) : storage.remove(AUTH_KEY)),
};

/** Normalized base URL or null when not configured / invalid. */
export function getBaseUrl(): string | null {
  const raw = getSettings().serverUrl.trim().replace(/\/+$/, '');
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:' ? raw : null;
  } catch {
    return null;
  }
}

export const isBackendConfigured = (): boolean => getBaseUrl() !== null;

/** Smart Scan video jobs can run on a stronger server of their own (VITE_SCAN_SERVER_URL), the rest stays on serverUrl. */
const SCAN_BASE = (import.meta.env.VITE_SCAN_SERVER_URL ?? '').trim().replace(/\/+$/, '');

function preflight(path: string): string {
  const base = path.startsWith('/api/scan') && /^https:\/\//.test(SCAN_BASE) ? SCAN_BASE : getBaseUrl();
  if (!base) throw new NotConfiguredError();
  if (getSettings().offlineMode) throw new OfflineError(true);
  if (!isOnline()) throw new OfflineError(false);
  return base;
}

function detailText(detail: unknown): string {
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return detail.map((d) => (d && typeof d === 'object' && 'msg' in d ? String((d as { msg: unknown }).msg) : String(d))).join('; ');
  return '';
}

async function toError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON error body */
  }
  const detail = body && typeof body === 'object' && 'detail' in body ? (body as { detail: unknown }).detail : body;
  if (res.status === 401 || res.status === 403) return new ApiError('unauthorized', 'Unauthorized', res.status, detail);
  if (res.status === 400 || res.status === 413 || res.status === 415 || res.status === 422) {
    return new ValidationApiError('validation', detailText(detail) || `HTTP ${res.status}`, res.status, detail);
  }
  return new ServerError('server', detailText(detail) || `HTTP ${res.status}`, res.status, detail);
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** JSON body (ignored when `form` is given). */
  body?: unknown;
  form?: FormData;
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** JSON request with timeout and typed errors. */
export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const base = preflight(path);
  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const onAbort = () => ctrl.abort();
  opts.signal?.addEventListener('abort', onAbort);
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = authToken.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined && !opts.form) headers['Content-Type'] = 'application/json';
  try {
    const res = await fetch(`${base}${path}`, {
      method: opts.method ?? (opts.body !== undefined || opts.form ? 'POST' : 'GET'),
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      signal: ctrl.signal,
    });
    if (!res.ok) throw await toError(res);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (timedOut) throw new ApiError('timeout', 'Request timed out');
    if (opts.signal?.aborted) throw new ApiError('aborted', 'Request aborted');
    throw new ApiError('network', e instanceof Error ? e.message : 'Network error');
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

export interface UploadOptions {
  /** Real upload progress 0..1 (from XHR upload events — never simulated). */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
}

/** Multipart upload with REAL progress events (fetch cannot report upload progress). */
export function apiUpload<T>(path: string, form: FormData, opts: UploadOptions = {}): Promise<T> {
  let base: string;
  try {
    base = preflight(path);
  } catch (e) {
    return Promise.reject(e);
  }
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}${path}`);
    xhr.timeout = opts.timeoutMs ?? 10 * 60_000;
    xhr.setRequestHeader('Accept', 'application/json');
    const token = authToken.get();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) opts.onProgress?.(ev.loaded / ev.total);
    };
    xhr.onload = () => {
      const res = new Response(xhr.responseText || null, { status: xhr.status });
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve((xhr.responseText ? JSON.parse(xhr.responseText) : undefined) as T);
        } catch {
          reject(new ServerError('server', 'Invalid JSON from server', xhr.status));
        }
      } else void toError(res).then(reject);
    };
    xhr.onerror = () => reject(new ApiError('network', 'Network error'));
    xhr.ontimeout = () => reject(new ApiError('timeout', 'Upload timed out'));
    xhr.onabort = () => reject(new ApiError('aborted', 'Upload aborted'));
    opts.signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(form);
  });
}

/** Shape of GET /api/health — which server-side integrations are configured (never secrets). */
export interface HealthResponse {
  status: 'ok';
  version: string;
  integrations: Record<string, { configured: boolean; detail?: string }>;
}

export const checkHealth = (signal?: AbortSignal): Promise<HealthResponse> =>
  apiRequest<HealthResponse>('/api/health', { timeoutMs: WAKE_TIMEOUT_MS, signal });

/** User-facing, localized message for any error thrown by the api client (or anything else). */
export function apiErrorMessage(e: unknown): string {
  if (!(e instanceof ApiError)) return translate(common, 'error.generic');
  switch (e.kind) {
    case 'not_configured':
      return translate(common, 'error.notConfigured');
    case 'offline':
      return translate(common, e instanceof OfflineError && e.byUserSetting ? 'error.offlineMode' : 'error.offline');
    case 'timeout':
      return translate(common, 'error.timeout');
    case 'validation':
      return translate(common, 'error.validation', { detail: e.message });
    case 'unauthorized':
      return translate(common, 'error.unauthorized');
    case 'aborted':
      return translate(common, 'error.aborted');
    case 'network':
      return translate(common, 'error.network');
    default:
      return translate(common, 'error.server', { status: e.status ?? '?' });
  }
}
