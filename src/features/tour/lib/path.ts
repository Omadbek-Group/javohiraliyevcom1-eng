/**
 * Camera paths: recorded walks and generated keyframe paths, sampled at any time t for preview / export.
 * World coordinates (three.js): x, y = height, z = plan y. Camera forward = (−sin yaw, 0, −cos yaw).
 */

export interface Pose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

export interface PathSample extends Pose {
  /** Seconds from the path start (strictly increasing). */
  t: number;
}

export type PathKind = 'recorded' | 'orbit' | 'walkthrough';

export interface CameraPath {
  kind: PathKind;
  samples: readonly PathSample[];
  duration: number;
  /** Floor the path walks on: its interior lamps light the preview / export. Absent for the orbit. */
  floorId?: string;
}

/** Recording / export limits. */
export const MAX_PATH_SEC = 120;
export const MIN_PATH_SEC = 1;
export const RECORD_INTERVAL_SEC = 0.1;

const TAU = Math.PI * 2;

/** Shortest-arc angle interpolation (handles wrap-around at ±π). */
export function lerpAngle(a: number, b: number, k: number): number {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * k;
}

/** Interpolated pose at time t (clamped to the path). Throws for an empty path. */
export function samplePath(samples: readonly PathSample[], t: number): Pose {
  const first = samples[0];
  const last = samples[samples.length - 1];
  if (!first || !last) throw new Error('empty path');
  if (!(t > first.t)) return pick(first);
  if (t >= last.t) return pick(last);
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((samples[mid] as PathSample).t <= t) lo = mid;
    else hi = mid;
  }
  const a = samples[lo] as PathSample;
  const b = samples[hi] as PathSample;
  const k = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    z: a.z + (b.z - a.z) * k,
    yaw: lerpAngle(a.yaw, b.yaw, k),
    pitch: a.pitch + (b.pitch - a.pitch) * k,
  };
}

const pick = ({ x, y, z, yaw, pitch }: Pose): Pose => ({ x, y, z, yaw, pitch });

/** Builds a path from samples, validating order and duration. Returns null when too short. */
export function makePath(kind: PathKind, samples: readonly PathSample[]): CameraPath | null {
  const clean = samples.filter((s, i) => i === 0 || s.t > (samples[i - 1] as PathSample).t);
  const last = clean[clean.length - 1];
  if (clean.length < 2 || !last || last.t < MIN_PATH_SEC) return null;
  if (last.t <= MAX_PATH_SEC) return { kind, samples: clean, duration: last.t };
  // long generated tours are sped up to fit the export limit
  const k = MAX_PATH_SEC / last.t;
  return { kind, samples: clean.map((s) => ({ ...s, t: s.t * k })), duration: MAX_PATH_SEC };
}

/** Accumulates samples while the user walks (at most every RECORD_INTERVAL_SEC, capped at MAX_PATH_SEC). */
export class PathRecorder {
  private samples: PathSample[] = [];
  private startMs: number | null = null;

  /** Returns false once the maximum length is reached (caller stops recording). */
  push(pose: Pose, nowMs: number): boolean {
    if (this.startMs === null) this.startMs = nowMs;
    const t = (nowMs - this.startMs) / 1000;
    if (t > MAX_PATH_SEC) return false;
    const prev = this.samples[this.samples.length - 1];
    if (!prev || t - prev.t >= RECORD_INTERVAL_SEC) this.samples.push({ ...pose, t });
    return true;
  }

  elapsed(nowMs: number): number {
    return this.startMs === null ? 0 : (nowMs - this.startMs) / 1000;
  }

  finish(kind: PathKind = 'recorded'): CameraPath | null {
    return makePath(kind, this.samples);
  }
}

/** Orbit around a center, always looking at it. */
export function orbitPath(center: { x: number; y: number; z: number }, radius: number, height: number, durationSec = 16, steps = 96): CameraPath {
  if (!(radius > 0) || !(durationSec > 0)) throw new RangeError('invalid orbit');
  const pitch = -Math.atan2(height - center.y, radius);
  const samples: PathSample[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * TAU;
    samples.push({ t: (i / steps) * durationSec, x: center.x + radius * Math.sin(a), y: height, z: center.z + radius * Math.cos(a), yaw: a, pitch });
  }
  return { kind: 'orbit', samples, duration: durationSec };
}

/** Yaw that faces along (dx, dz). */
export const headingYaw = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

/**
 * Walking path through plan waypoints at eye height: walks each leg at `speed` (m/s) and turns in
 * place for `turnSec` at every corner. A single waypoint becomes a slow 360° look-around.
 */
export function waypointPath(points: readonly { x: number; y: number }[], eyeY: number, speed = 1.1, turnSec = 0.8, startYaw = 0): CameraPath | null {
  if (!points.length || !(speed > 0)) return null;
  const first = points[0] as { x: number; y: number };
  if (points.length === 1) {
    const samples: PathSample[] = [];
    const dur = 12;
    for (let i = 0; i <= 48; i += 1) samples.push({ t: (i / 48) * dur, x: first.x, y: eyeY, z: first.y, yaw: startYaw + (i / 48) * TAU, pitch: 0 });
    return { kind: 'walkthrough', samples, duration: dur };
  }
  const samples: PathSample[] = [];
  let t = 0;
  let yaw = startYaw;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i] as { x: number; y: number };
    const b = points[i + 1] as { x: number; y: number };
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 0.05) continue;
    const legYaw = headingYaw(b.x - a.x, b.y - a.y);
    samples.push({ t, x: a.x, y: eyeY, z: a.y, yaw, pitch: 0 });
    t += samples.length === 1 ? 0.6 : turnSec;
    yaw = lerpAngle(yaw, legYaw, 1);
    samples.push({ t, x: a.x, y: eyeY, z: a.y, yaw, pitch: 0 });
    t += len / speed;
    samples.push({ t, x: b.x, y: eyeY, z: b.y, yaw, pitch: 0 });
  }
  const dedup = samples.filter((s, i) => i === 0 || s.t > (samples[i - 1] as PathSample).t);
  return makePath('walkthrough', dedup);
}
