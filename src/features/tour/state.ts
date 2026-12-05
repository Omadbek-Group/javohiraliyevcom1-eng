import { createStore, storage } from '../../core/store';
import type { CameraPath } from './lib/path';
import { CITIES, DEFAULT_CITY_ID, findCity, localToUtcMs, todayIso } from './lib/solar';

/** Per-project view preferences (per device, localStorage) — lighting and sun simulation. */
export interface TourPrefs {
  mode: 'day' | 'night';
  cityId: string;
  /** "YYYY-MM-DD" in the city's time zone. */
  dateIso: string;
  /** Local clock time, minutes after midnight. */
  minutes: number;
  /** Bearing of true north, clockwise from the plan's up direction (house orientation). */
  northDeg: number;
  interiorOn: boolean;
  interiorLevel: number;
}

const key = (projectId: string) => `usta360.tour.${projectId}`;

export function defaultPrefs(now = Date.now()): TourPrefs {
  const city = findCity(DEFAULT_CITY_ID);
  return { mode: 'day', cityId: city.id, dateIso: todayIso(city.utcOffset, now), minutes: 12 * 60, northDeg: 0, interiorOn: false, interiorLevel: 0.5 };
}

const num = (v: unknown, min: number, max: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : d);

export function sanitizePrefs(raw: unknown, d: TourPrefs = defaultPrefs()): TourPrefs {
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const cityId = typeof r.cityId === 'string' && CITIES.some((c) => c.id === r.cityId) ? r.cityId : d.cityId;
  const dateIso = typeof r.dateIso === 'string' && localToUtcMs(r.dateIso, 0, 0) !== null ? r.dateIso : d.dateIso;
  return {
    mode: r.mode === 'night' ? 'night' : 'day',
    cityId,
    dateIso,
    minutes: num(r.minutes, 0, 1439, d.minutes),
    northDeg: num(r.northDeg, 0, 359, d.northDeg),
    interiorOn: typeof r.interiorOn === 'boolean' ? r.interiorOn : d.interiorOn,
    interiorLevel: num(r.interiorLevel, 0, 1, d.interiorLevel),
  };
}

export const loadPrefs = (projectId: string): TourPrefs => sanitizePrefs(storage.read(key(projectId)));
export const savePrefs = (projectId: string, prefs: TourPrefs): void => {
  storage.write(key(projectId), prefs);
};

/** Camera paths per project for this app session (survive navigating away from the tour). */
export const pathStore = createStore<Record<string, CameraPath>>({});

export function setPath(projectId: string, path: CameraPath | null): void {
  pathStore.set((prev) => {
    const next = { ...prev };
    if (path) next[projectId] = path;
    else delete next[projectId];
    return next;
  });
}
