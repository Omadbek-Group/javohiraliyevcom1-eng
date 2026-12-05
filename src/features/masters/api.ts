import { ApiError, apiErrorMessage, apiRequest, authToken } from '../../core/api';
import { translate } from '../../core/i18n';
import { mastersI18n } from './i18n';

/** Client for /api/masters and /api/auth (backend/app/routers). Vocabularies mirror backend/app/masters/schemas.py. */

export const PROFESSIONS = ['builder', 'bricklayer', 'plasterer', 'tiler', 'plumber', 'electrician', 'architect', 'designer', 'painter', 'carpenter'] as const;
export const REGIONS = ['tashkent_city', 'tashkent', 'andijan', 'bukhara', 'fergana', 'jizzakh', 'khorezm', 'namangan', 'navoiy', 'kashkadarya', 'karakalpakstan', 'samarkand', 'syrdarya', 'surkhandarya'] as const;
export type Profession = (typeof PROFESSIONS)[number];
export type Region = (typeof REGIONS)[number];
export type MasterKind = 'individual' | 'team';
export type MasterSort = 'rating' | 'experience' | 'recent';

export interface MasterSummary {
  id: string;
  name: string;
  kind: MasterKind;
  profession: Profession;
  experience_years: number;
  region: Region;
  city: string;
  service_area: string;
  average_rating: number | null;
  reviews_count: number;
}
export interface MasterDetail extends MasterSummary {
  bio: string;
  phone: string | null;
  telegram: string | null;
  is_own: boolean;
  reviews: { id: string; author_name: string; rating: number; text: string; created_at: number; is_own: boolean }[];
  viewer_has_reviewed: boolean;
}
export interface MasterInput {
  name: string;
  kind: MasterKind;
  profession: Profession;
  experience_years: number;
  region: Region;
  city: string;
  service_area: string;
  bio: string;
  phone: string | null;
  telegram: string | null;
}
export interface User { id: string; email: string; name: string; phone: string | null; master_id: string | null }

export interface MasterFilter { q: string; profession: Profession | ''; region: Region | ''; sort: MasterSort }

export function listMasters(f: MasterFilter, signal?: AbortSignal): Promise<{ items: MasterSummary[]; total: number }> {
  const qs = new URLSearchParams({ sort: f.sort, limit: '50' });
  if (f.q.trim()) qs.set('q', f.q.trim());
  if (f.profession) qs.set('profession', f.profession);
  if (f.region) qs.set('region', f.region);
  return apiRequest(`/api/masters?${qs}`, { signal });
}
export const getMaster = (id: string) => apiRequest<MasterDetail>(`/api/masters/${encodeURIComponent(id)}`);
export const getOwnMaster = () => apiRequest<MasterDetail>('/api/masters/me');
export const saveOwnMaster = (body: MasterInput) => apiRequest<MasterDetail>('/api/masters/me', { method: 'PUT', body });
export const addReview = (id: string, rating: number, text: string) =>
  apiRequest<MasterDetail>(`/api/masters/${encodeURIComponent(id)}/reviews`, { body: { rating, text } });

export const authStatus = () => apiRequest<{ configured: boolean }>('/api/auth/status', { timeoutMs: 8000 });
export const getMe = () => apiRequest<User>('/api/auth/me');

async function session(path: string, body: object): Promise<User> {
  const res = await apiRequest<{ token: string; user: User }>(path, { body });
  authToken.set(res.token);
  return res.user;
}
export const login = (email: string, password: string) => session('/api/auth/login', { email, password });
export const register = (email: string, password: string, name: string) => session('/api/auth/register', { email, password, name });
export const logout = (): void => authToken.set(null);

/** Localized message: known backend `detail` codes first, then the generic API message. */
export function mastersErrorMessage(e: unknown): string {
  if (e instanceof ApiError && typeof e.detail === 'string') {
    const msg = translate(mastersI18n, `err.${e.detail}`);
    if (msg !== `err.${e.detail}`) return msg;
  }
  return apiErrorMessage(e);
}
