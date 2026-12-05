import { createPersistedStore, useStore } from './store';

export type Lang = 'uz' | 'ru' | 'en';
export type ThemeSetting = 'light' | 'dark' | 'system';
export type UnitSystem = 'metric' | 'imperial';
export type Currency = 'UZS' | 'USD' | 'RUB';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type GraphicsSetting = 'auto' | GraphicsQuality;
export type UserRole = 'builder' | 'homeowner' | 'architect' | 'renovator';

export const LANGS: readonly Lang[] = ['uz', 'ru', 'en'];
export const CURRENCIES: readonly Currency[] = ['UZS', 'USD', 'RUB'];
export const USER_ROLES: readonly UserRole[] = ['builder', 'homeowner', 'architect', 'renovator'];

export interface Settings {
  language: Lang;
  theme: ThemeSetting;
  units: UnitSystem;
  /** Display currency. All amounts are STORED in UZS. */
  currency: Currency;
  /** User-entered exchange rates: how many UZS one unit costs. null = not entered (no fake live rates). */
  rates: { USD: number | null; RUB: number | null };
  graphics: GraphicsSetting;
  /** When true the app makes no network requests (features must show the offline state). */
  offlineMode: boolean;
  haptics: boolean;
  /** Backend base URL, e.g. https://api.example.uz — empty means "not configured". */
  serverUrl: string;
  role: UserRole | null;
  onboardingDone: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'uz',
  theme: 'system',
  units: 'metric',
  currency: 'UZS',
  rates: { USD: null, RUB: null },
  graphics: 'auto',
  offlineMode: false,
  haptics: true,
  serverUrl: import.meta.env.VITE_SERVER_URL ?? '', // baked into the APK at build time
  role: null,
  onboardingDone: false,
};

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;
const rate = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

export function sanitizeSettings(raw: unknown, d: Settings = DEFAULT_SETTINGS): Settings {
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const rates = (r.rates && typeof r.rates === 'object' ? r.rates : {}) as Record<string, unknown>;
  return {
    language: oneOf(r.language, LANGS, d.language),
    theme: oneOf(r.theme, ['light', 'dark', 'system'] as const, d.theme),
    units: oneOf(r.units, ['metric', 'imperial'] as const, d.units),
    currency: oneOf(r.currency, CURRENCIES, d.currency),
    rates: { USD: rate(rates.USD), RUB: rate(rates.RUB) },
    graphics: oneOf(r.graphics, ['auto', 'low', 'medium', 'high'] as const, d.graphics),
    offlineMode: bool(r.offlineMode, d.offlineMode),
    haptics: bool(r.haptics, d.haptics),
    serverUrl: (typeof r.serverUrl === 'string' && r.serverUrl.trim()) || d.serverUrl,
    role: r.role == null ? null : oneOf(r.role, USER_ROLES, d.role ?? 'homeowner'),
    onboardingDone: bool(r.onboardingDone, d.onboardingDone),
  };
}

export const settingsStore = createPersistedStore<Settings>('usta360.settings.v1', DEFAULT_SETTINGS, sanitizeSettings);

export const getSettings = (): Settings => settingsStore.get();

/** Immutable partial update; the store persists automatically. */
export function updateSettings(patch: Partial<Settings>): void {
  settingsStore.set((prev) => sanitizeSettings({ ...prev, ...patch }, prev));
}

export function useSettings(): Settings;
export function useSettings<S>(selector: (s: Settings) => S): S;
export function useSettings<S>(selector?: (s: Settings) => S): Settings | S {
  return useStore(settingsStore, selector ?? ((s: Settings) => s as unknown as S));
}

/** Picks a quality for "auto" from device memory / CPU cores (weak phones get "low"). */
export function detectGraphicsQuality(
  nav: { deviceMemory?: number; hardwareConcurrency?: number } = typeof navigator === 'undefined'
    ? {}
    : (navigator as Navigator & { deviceMemory?: number }),
): GraphicsQuality {
  const mem = nav.deviceMemory ?? 4;
  const cores = nav.hardwareConcurrency ?? 4;
  if (mem <= 3 || cores <= 4) return 'low';
  if (mem <= 6 || cores <= 6) return 'medium';
  return 'high';
}

export const resolveGraphicsQuality = (setting: GraphicsSetting): GraphicsQuality =>
  setting === 'auto' ? detectGraphicsQuality() : setting;

export const useGraphicsQuality = (): GraphicsQuality => resolveGraphicsQuality(useSettings((s) => s.graphics));
