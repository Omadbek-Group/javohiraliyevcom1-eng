/**
 * Solar position (NOAA / Meeus low-precision algorithm, ~0.01° declination, ~1 min equation of time accuracy
 * for years 1900–2100). Pure functions, no three.js.
 */

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export interface SunPosition {
  /** Compass bearing of the sun, degrees clockwise from true north (0..360). */
  azimuthDeg: number;
  /** Geometric elevation above the horizon (degrees, negative = below). */
  elevationDeg: number;
  declinationDeg: number;
  /** Equation of time in minutes (apparent − mean solar time). */
  equationOfTimeMin: number;
}

export interface City {
  id: string;
  lat: number;
  lon: number;
  /** Standard time offset from UTC (hours). Uzbekistan: UTC+5, no DST. */
  utcOffset: number;
}

/** Regional centers of Uzbekistan (real coordinates); Tashkent is the default. */
export const CITIES: readonly City[] = [
  { id: 'tashkent', lat: 41.2995, lon: 69.2401, utcOffset: 5 },
  { id: 'samarkand', lat: 39.6542, lon: 66.9597, utcOffset: 5 },
  { id: 'bukhara', lat: 39.7747, lon: 64.4286, utcOffset: 5 },
  { id: 'fergana', lat: 40.3864, lon: 71.7864, utcOffset: 5 },
  { id: 'namangan', lat: 40.9983, lon: 71.6726, utcOffset: 5 },
  { id: 'andijan', lat: 40.7821, lon: 72.3442, utcOffset: 5 },
  { id: 'karshi', lat: 38.8606, lon: 65.7891, utcOffset: 5 },
  { id: 'termez', lat: 37.2242, lon: 67.2783, utcOffset: 5 },
  { id: 'nukus', lat: 42.4531, lon: 59.6103, utcOffset: 5 },
  { id: 'urgench', lat: 41.55, lon: 60.6333, utcOffset: 5 },
];
export const DEFAULT_CITY_ID = 'tashkent';

export const findCity = (id: string): City => CITIES.find((c) => c.id === id) ?? (CITIES[0] as City);

const mod = (v: number, m: number): number => ((v % m) + m) % m;

/** Sun position for an instant (epoch ms, UTC) at a location. Throws RangeError for invalid input. */
export function solarPosition(utcMs: number, latDeg: number, lonDeg: number): SunPosition {
  if (!Number.isFinite(utcMs) || !Number.isFinite(latDeg) || !Number.isFinite(lonDeg)) throw new RangeError('non-finite input');
  if (Math.abs(latDeg) > 90 || Math.abs(lonDeg) > 180) throw new RangeError('coordinates out of range');

  const jd = utcMs / 86_400_000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mr = M * RAD;
  const C = Math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + Math.sin(3 * Mr) * 0.000289;
  const omega = (125.04 - 1934.136 * T) * RAD;
  const lambda = (L0 + C - 0.00569 - 0.00478 * Math.sin(omega)) * RAD;
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = (eps0 + 0.00256 * Math.cos(omega)) * RAD;
  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda));

  const y = Math.tan(eps / 2) ** 2;
  const L0r = L0 * RAD;
  const eot =
    4 *
    DEG *
    (y * Math.sin(2 * L0r) - 2 * e * Math.sin(Mr) + 4 * e * y * Math.sin(Mr) * Math.cos(2 * L0r) - 0.5 * y * y * Math.sin(4 * L0r) - 1.25 * e * e * Math.sin(2 * Mr));

  const utcMinutes = mod(utcMs / 60_000, 1440);
  const trueSolarMin = mod(utcMinutes + eot + 4 * lonDeg, 1440);
  const ha = (trueSolarMin / 4 - 180) * RAD;
  const lat = latDeg * RAD;

  const cosZen = Math.min(1, Math.max(-1, Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha)));
  const elevation = 90 - Math.acos(cosZen) * DEG;
  const az = mod(Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) * DEG + 180, 360);

  return { azimuthDeg: az, elevationDeg: elevation, declinationDeg: decl * DEG, equationOfTimeMin: eot };
}

/** "YYYY-MM-DD" + minutes after local midnight in a fixed UTC offset → epoch ms. Returns null for invalid dates. */
export function localToUtcMs(dateIso: string, minutesOfDay: number, utcOffsetHours: number): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!m || !Number.isFinite(minutesOfDay) || !Number.isFinite(utcOffsetHours)) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const base = Date.UTC(y, mo - 1, d);
  const check = new Date(base);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return base + (minutesOfDay - utcOffsetHours * 60) * 60_000;
}

/** Today's date ("YYYY-MM-DD") in a fixed UTC offset. */
export function todayIso(utcOffsetHours: number, now = Date.now()): string {
  return new Date(now + utcOffsetHours * 3_600_000).toISOString().slice(0, 10);
}

/**
 * World-space unit vector pointing TO the sun (three.js: x right, y up, z = plan y).
 * `northDeg` = compass bearing of true north measured clockwise from the plan's "up" direction (−plan y),
 * i.e. 0 when the plan is drawn north-up.
 */
export function sunDirection(azimuthDeg: number, elevationDeg: number, northDeg: number): { x: number; y: number; z: number } {
  const phi = (azimuthDeg + northDeg) * RAD;
  const el = elevationDeg * RAD;
  return { x: Math.cos(el) * Math.sin(phi), y: Math.sin(el), z: -Math.cos(el) * Math.cos(phi) };
}

/** "HH:MM" for minutes after midnight. */
export function formatClock(minutes: number): string {
  const m = mod(Math.round(minutes), 1440);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
