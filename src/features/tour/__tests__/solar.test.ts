import { describe, expect, it } from 'vitest';
import { findCity, formatClock, localToUtcMs, solarPosition, sunDirection, todayIso } from '../lib/solar';

const TASHKENT = findCity('tashkent');

/** Scans one local day minute by minute for the maximum sun elevation. */
function solarNoon(dateIso: string) {
  let best = { minutes: 0, elevation: -90, azimuth: 0 };
  for (let m = 9 * 60; m <= 15 * 60; m += 1) {
    const ms = localToUtcMs(dateIso, m, TASHKENT.utcOffset) as number;
    const p = solarPosition(ms, TASHKENT.lat, TASHKENT.lon);
    if (p.elevationDeg > best.elevation) best = { minutes: m, elevation: p.elevationDeg, azimuth: p.azimuthDeg };
  }
  return best;
}

describe('solarPosition', () => {
  it('June solstice in Tashkent: noon elevation 90 − (lat − 23.44°), at ≈12:25 local, due south', () => {
    const noon = solarNoon('2024-06-21');
    expect(noon.elevation).toBeCloseTo(90 - (41.2995 - 23.44), 0);
    // 12:00 + 4 min × (75° − 69.24°) − EoT(≈ −1.7 min) ≈ 12:24.7
    expect(Math.abs(noon.minutes - (12 * 60 + 25))).toBeLessThanOrEqual(2);
    expect(Math.abs(noon.azimuth - 180)).toBeLessThan(1.5);
  });

  it('December solstice in Tashkent: noon elevation ≈ 25.3°', () => {
    const noon = solarNoon('2024-12-21');
    expect(Math.abs(noon.elevation - (90 - 41.2995 - 23.44))).toBeLessThan(0.3);
  });

  it('declination ≈ ±23.44° at the solstices and ≈ 0 at the equinox', () => {
    const jun = solarPosition(Date.UTC(2024, 5, 20, 21), 0, 0);
    const dec = solarPosition(Date.UTC(2024, 11, 21, 9), 0, 0);
    const mar = solarPosition(Date.UTC(2024, 2, 20, 3), 0, 0);
    expect(Math.abs(jun.declinationDeg - 23.44)).toBeLessThan(0.05);
    expect(Math.abs(dec.declinationDeg + 23.44)).toBeLessThan(0.05);
    expect(Math.abs(mar.declinationDeg)).toBeLessThan(0.1);
  });

  it('equation of time matches the known extremes (+16.4 min early Nov, −14.2 min mid Feb)', () => {
    expect(solarPosition(Date.UTC(2024, 10, 3, 12), 0, 0).equationOfTimeMin).toBeCloseTo(16.4, 0);
    expect(solarPosition(Date.UTC(2024, 1, 11, 12), 0, 0).equationOfTimeMin).toBeCloseTo(-14.2, 0);
  });

  it('equinox sunrise is due east and morning sun is in the east half', () => {
    let rise: { az: number } | null = null;
    for (let m = 4 * 60; m < 9 * 60 && !rise; m += 1) {
      const p = solarPosition(localToUtcMs('2024-03-20', m, 5) as number, TASHKENT.lat, TASHKENT.lon);
      if (p.elevationDeg > 0) rise = { az: p.azimuthDeg };
    }
    expect(rise).not.toBeNull();
    expect(Math.abs((rise as { az: number }).az - 90)).toBeLessThan(2);
    const morning = solarPosition(localToUtcMs('2024-03-20', 9 * 60, 5) as number, TASHKENT.lat, TASHKENT.lon);
    expect(morning.azimuthDeg).toBeGreaterThan(90);
    expect(morning.azimuthDeg).toBeLessThan(180);
  });

  it('is below the horizon at local midnight', () => {
    const p = solarPosition(localToUtcMs('2024-06-21', 0, 5) as number, TASHKENT.lat, TASHKENT.lon);
    expect(p.elevationDeg).toBeLessThan(0);
  });

  it('rejects invalid input', () => {
    expect(() => solarPosition(Number.NaN, 41, 69)).toThrow(RangeError);
    expect(() => solarPosition(0, 91, 69)).toThrow(RangeError);
    expect(() => solarPosition(0, 41, 181)).toThrow(RangeError);
  });
});

describe('time helpers', () => {
  it('converts local UTC+5 time to UTC', () => {
    expect(localToUtcMs('2024-06-21', 12 * 60, 5)).toBe(Date.UTC(2024, 5, 21, 7));
    expect(localToUtcMs('2024-02-30', 0, 5)).toBeNull();
    expect(localToUtcMs('21.06.2024', 0, 5)).toBeNull();
    expect(localToUtcMs('2024-06-21', Number.NaN, 5)).toBeNull();
  });

  it('formats clock time and today in a fixed offset', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(13 * 60 + 5)).toBe('13:05');
    expect(todayIso(5, Date.UTC(2024, 0, 1, 20))).toBe('2024-01-02');
  });
});

describe('sunDirection', () => {
  const close = (v: { x: number; y: number; z: number }, e: [number, number, number]) => {
    expect(v.x).toBeCloseTo(e[0], 6);
    expect(v.y).toBeCloseTo(e[1], 6);
    expect(v.z).toBeCloseTo(e[2], 6);
  };
  it('maps compass bearings to world axes for a north-up plan', () => {
    close(sunDirection(180, 0, 0), [0, 0, 1]); // south = plan down = +z
    close(sunDirection(90, 0, 0), [1, 0, 0]); // east = plan right = +x
    close(sunDirection(0, 90, 0), [0, 1, 0]); // zenith
  });
  it('rotates with the house orientation', () => {
    // true north points to the plan's right → south is the plan's left
    close(sunDirection(180, 0, 90), [-1, 0, 0]);
  });
});
