import { NORMAL_STRENGTH, shaderFor, type Pattern } from './patterns';

/** Raw RGBA pixel buffers of one generated texture set (pure data — testable without WebGL/canvas). */
export interface TexturePixels {
  size: number;
  /** sRGB color, RGBA8. */
  albedo: Uint8Array;
  /** Tangent-space normal map, RGBA8 (linear). */
  normal: Uint8Array;
  /** Roughness in the G channel (three.js convention), RGBA8 (linear). */
  roughness: Uint8Array;
}

const byte = (x: number): number => (x <= 0 ? 0 : x >= 255 ? 255 : Math.round(x));

/** Runs the pattern shader over a size×size grid (seamless: u, v sample pixel centers in [0,1)). */
export function generatePixels(pattern: Pattern, baseHex: string, size: number): TexturePixels {
  if (!Number.isInteger(size) || size < 4 || size > 4096) throw new RangeError(`Invalid texture size: ${size}`);
  const shader = shaderFor(pattern, baseHex);
  const n = size * size;
  const albedo = new Uint8Array(n * 4);
  const roughness = new Uint8Array(n * 4);
  const height = new Float32Array(n);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const px = shader((x + 0.5) / size, v);
      const o = i * 4;
      albedo[o] = byte(px.c[0]);
      albedo[o + 1] = byte(px.c[1]);
      albedo[o + 2] = byte(px.c[2]);
      albedo[o + 3] = 255;
      const r = byte(px.r * 255);
      roughness[o] = r;
      roughness[o + 1] = r;
      roughness[o + 2] = r;
      roughness[o + 3] = 255;
      height[i] = Number.isFinite(px.h) ? px.h : 0;
    }
  }
  return { size, albedo, normal: heightToNormal(height, size, NORMAL_STRENGTH[pattern.type]), roughness };
}

/** Central-difference normal map from a wrapped height field (keeps the texture seamless). */
export function heightToNormal(height: Float32Array, size: number, strength: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const k = strength * (size / 256);
  const at = (x: number, y: number): number => height[((y + size) % size) * size + ((x + size) % size)] ?? 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * k;
      const dy = (at(x, y + 1) - at(x, y - 1)) * k;
      const len = Math.hypot(dx, dy, 1);
      const o = (y * size + x) * 4;
      out[o] = byte((-dx / len * 0.5 + 0.5) * 255);
      out[o + 1] = byte((-dy / len * 0.5 + 0.5) * 255);
      out[o + 2] = byte((1 / len * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }
  return out;
}
