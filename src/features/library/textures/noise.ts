/**
 * Deterministic, seamlessly tileable noise for procedural textures (pure JS, no canvas/WebGL).
 * All coordinates are in texture space u, v ∈ [0, 1); periods are integers so the result wraps.
 * Hash-based (seeded) — the same input always gives the same pixels, nothing is random.
 */

/** Integer hash → [0, 1). */
export function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const wrap = (i: number, p: number): number => ((i % p) + p) % p;
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Tileable value noise with separate periods per axis (stretched noise for grain/streaks). */
export function vnoise2(u: number, v: number, px: number, py: number, seed: number): number {
  const x = u * px;
  const y = v * py;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = smooth(x - x0);
  const sy = smooth(y - y0);
  const xa = wrap(x0, px);
  const xb = wrap(x0 + 1, px);
  const ya = wrap(y0, py);
  const yb = wrap(y0 + 1, py);
  const a = hash2(xa, ya, seed);
  const b = hash2(xb, ya, seed);
  const c = hash2(xa, yb, seed);
  const d = hash2(xb, yb, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export const vnoise = (u: number, v: number, period: number, seed: number): number => vnoise2(u, v, period, period, seed);

/** Fractal (fBm) tileable noise normalized to [0, 1]. */
export function fbm2(u: number, v: number, px: number, py: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = px;
  let fy = py;
  for (let o = 0; o < octaves; o++) {
    sum += vnoise2(u, v, fx, fy, seed + o * 101) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

export const fbm = (u: number, v: number, period: number, octaves: number, seed: number): number =>
  fbm2(u, v, period, period, octaves, seed);

export interface Cell {
  /** Distance to the nearest feature point (cell units). */
  f1: number;
  /** Distance to the second nearest. */
  f2: number;
  /** Stable id of the nearest cell (for per-stone tint). */
  id: number;
}

/** Tileable Voronoi (Worley) noise: `cells` × `cells` jittered feature points. */
export function voronoi(u: number, v: number, cells: number, seed: number, jitter = 0.8): Cell {
  const x = u * cells;
  const y = v * cells;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let f1 = Infinity;
  let f2 = Infinity;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = wrap(cx + i, cells);
      const gy = wrap(cy + j, cells);
      const px = cx + i + 0.5 + (hash2(gx, gy, seed) - 0.5) * jitter;
      const py = cy + j + 0.5 + (hash2(gx, gy, seed + 7) - 0.5) * jitter;
      const d = Math.hypot(px - x, py - y);
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = gy * cells + gx;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  return { f1, f2, id };
}

export const fract = (x: number): number => x - Math.floor(x);
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}
