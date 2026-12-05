import { ApiError, WAKE_TIMEOUT_MS, apiErrorMessage, apiRequest, apiUpload } from '../../core/api';
import { translate } from '../../core/i18n';
import { aiI18n } from './i18n';
import type { AiStatus, ArchitectRequest, ArchitectResponse, RemontResponse, RemontStyle } from './types';

/** Client for /api/ai. The app never holds AI keys: the backend calls Claude / the image provider. */

/** Claude may need a repair round on top of a long first answer; the backend allows ~200 s per call. */
const ARCHITECT_TIMEOUT_MS = 7 * 60_000;
const REMONT_TIMEOUT_MS = 6 * 60_000;

export const fetchAiStatus = (signal?: AbortSignal): Promise<AiStatus> =>
  apiRequest<AiStatus>('/api/ai/status', { timeoutMs: WAKE_TIMEOUT_MS, signal });

export const requestArchitect = (body: ArchitectRequest, signal?: AbortSignal): Promise<ArchitectResponse> =>
  apiRequest<ArchitectResponse>('/api/ai/architect', { body, timeoutMs: ARCHITECT_TIMEOUT_MS, signal });

export interface RemontInput {
  image: Blob;
  style: RemontStyle;
  notes: string;
  variants: number;
}

export function requestRemont(input: RemontInput, onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<RemontResponse> {
  const form = new FormData();
  form.append('image', input.image, 'room.jpg');
  form.append('style', input.style);
  form.append('notes', input.notes.trim());
  form.append('variants', String(input.variants));
  return apiUpload<RemontResponse>('/api/ai/remont', form, { onProgress, signal, timeoutMs: REMONT_TIMEOUT_MS });
}

/** Stable error codes sent by backend/app/ai/errors.py as the HTTP `detail`. */
const CODE_KEYS = {
  ai_not_configured: 'errors.aiNotConfigured',
  image_not_configured: 'errors.imageNotConfigured',
  ai_busy: 'errors.busy',
  ai_timeout: 'errors.timeout',
  ai_upstream: 'errors.upstream',
  ai_invalid_output: 'errors.invalidOutput',
  ai_refused: 'errors.refused',
  rate_limited: 'errors.rateLimited',
  bad_image: 'errors.badImage',
} as const;

export type AiErrorCode = keyof typeof CODE_KEYS;

export function aiErrorCode(e: unknown): AiErrorCode | null {
  if (!(e instanceof ApiError) || typeof e.detail !== 'string') return null;
  return e.detail in CODE_KEYS ? (e.detail as AiErrorCode) : null;
}

/** Localized, user-facing message for any error from the AI endpoints. */
export function aiErrorMessage(e: unknown): string {
  const code = aiErrorCode(e);
  if (code) return translate(aiI18n, CODE_KEYS[code]);
  if (e instanceof ApiError && e.status === 413) return translate(aiI18n, 'errors.tooLarge');
  return apiErrorMessage(e);
}

/** True when the error means "the server side is not set up" (show the setup notice, not a retry). */
export const isNotConfiguredError = (e: unknown): boolean => {
  const code = aiErrorCode(e);
  return code === 'ai_not_configured' || code === 'image_not_configured' || (e instanceof ApiError && e.kind === 'not_configured');
};
