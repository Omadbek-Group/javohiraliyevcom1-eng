import { describe, expect, it } from 'vitest';
import { MAX_PATH_SEC, PathRecorder, headingYaw, lerpAngle, makePath, orbitPath, samplePath, waypointPath, type PathSample } from '../lib/path';

const s = (t: number, x: number, yaw = 0): PathSample => ({ t, x, y: 1.6, z: 0, yaw, pitch: 0 });

describe('samplePath', () => {
  const samples = [s(0, 0), s(2, 4), s(4, 4, 1)];

  it('interpolates linearly between samples', () => {
    expect(samplePath(samples, 1).x).toBeCloseTo(2, 9);
    expect(samplePath(samples, 3).yaw).toBeCloseTo(0.5, 9);
  });

  it('clamps before the start and after the end', () => {
    expect(samplePath(samples, -5).x).toBe(0);
    expect(samplePath(samples, 99)).toEqual({ x: 4, y: 1.6, z: 0, yaw: 1, pitch: 0 });
  });

  it('throws on an empty path', () => {
    expect(() => samplePath([], 0)).toThrow();
  });
});

describe('lerpAngle', () => {
  it('takes the short way across ±π', () => {
    const mid = lerpAngle(3, -3, 0.5);
    expect(Math.abs(Math.abs(mid) - Math.PI)).toBeLessThan(0.15);
    expect(lerpAngle(0, 1, 0.25)).toBeCloseTo(0.25, 9);
  });
});

describe('PathRecorder', () => {
  const pose = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0 };

  it('keeps samples at most every 100 ms and builds a path', () => {
    const r = new PathRecorder();
    for (let ms = 0; ms <= 2000; ms += 16) r.push({ ...pose, x: ms / 1000 }, 1000 + ms);
    const path = r.finish();
    expect(path).not.toBeNull();
    const ts = path?.samples.map((p) => p.t) ?? [];
    ts.slice(1).forEach((t, i) => expect(t - (ts[i] as number)).toBeGreaterThanOrEqual(0.1 - 1e-9));
    expect(path?.duration).toBeGreaterThan(1.8);
  });

  it('rejects paths shorter than one second', () => {
    const r = new PathRecorder();
    r.push(pose, 0);
    r.push(pose, 500);
    expect(r.finish()).toBeNull();
  });

  it('reports the maximum length', () => {
    const r = new PathRecorder();
    r.push(pose, 0);
    expect(r.push(pose, (MAX_PATH_SEC + 1) * 1000)).toBe(false);
  });
});

describe('generated paths', () => {
  it('orbit always looks at the center', () => {
    const p = orbitPath({ x: 5, y: 2, z: 5 }, 10, 8, 16, 32);
    expect(p.duration).toBe(16);
    for (const q of p.samples) {
      const fx = -Math.sin(q.yaw);
      const fz = -Math.cos(q.yaw);
      const tx = (5 - q.x) / 10;
      const tz = (5 - q.z) / 10;
      expect(fx).toBeCloseTo(tx, 6);
      expect(fz).toBeCloseTo(tz, 6);
      expect(q.pitch).toBeLessThan(0);
    }
    expect(() => orbitPath({ x: 0, y: 0, z: 0 }, 0, 1)).toThrow(RangeError);
  });

  it('walks waypoints at the given speed, turning first', () => {
    const p = waypointPath([{ x: 0, y: 0 }, { x: 2.2, y: 0 }], 1.6, 1.1, 0.8, 0);
    expect(p?.duration).toBeCloseTo(0.6 + 2, 9);
    const end = samplePath(p?.samples ?? [], 99);
    expect(end.x).toBeCloseTo(2.2, 9);
    expect(end.yaw).toBeCloseTo(headingYaw(1, 0), 9);
    expect(-Math.sin(end.yaw)).toBeCloseTo(1, 9); // facing +x
  });

  it('turns in place for a single waypoint', () => {
    const p = waypointPath([{ x: 1, y: 1 }], 1.6);
    expect(p?.duration).toBe(12);
    expect(p?.samples.every((q) => q.x === 1 && q.z === 1)).toBe(true);
  });

  it('speeds up paths longer than the export limit', () => {
    const long = makePath('walkthrough', [s(0, 0), s(MAX_PATH_SEC * 2, 10)]);
    expect(long?.duration).toBe(MAX_PATH_SEC);
    expect(long?.samples[1]?.t).toBe(MAX_PATH_SEC);
  });
});
