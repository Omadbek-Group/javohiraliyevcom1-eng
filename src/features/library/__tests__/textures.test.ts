// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { clearLibraryCaches, createMaterial } from '../api';
import { MATERIAL_DEFS } from '../materials/catalog';
import { generatePixels, heightToNormal } from '../textures/generate';
import { fbm, hash2, vnoise, voronoi } from '../textures/noise';

/** Mean absolute RGB difference between two pixel columns. */
function colDiff(px: Uint8Array, size: number, a: number, b: number): number {
  let sum = 0;
  for (let y = 0; y < size; y++) {
    for (let c = 0; c < 3; c++) sum += Math.abs((px[(y * size + a) * 4 + c] ?? 0) - (px[(y * size + b) * 4 + c] ?? 0));
  }
  return sum / (size * 3);
}

function rowDiff(px: Uint8Array, size: number, a: number, b: number): number {
  let sum = 0;
  for (let x = 0; x < size; x++) {
    for (let c = 0; c < 3; c++) sum += Math.abs((px[(a * size + x) * 4 + c] ?? 0) - (px[(b * size + x) * 4 + c] ?? 0));
  }
  return sum / (size * 3);
}

describe('noise', () => {
  it('is deterministic and bounded', () => {
    expect(hash2(3, 4, 5)).toBe(hash2(3, 4, 5));
    for (let i = 0; i < 200; i++) {
      const u = (i * 0.137) % 1;
      const v = (i * 0.291) % 1;
      const n = fbm(u, v, 4, 4, 1);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThanOrEqual(1);
    }
  });

  it('wraps seamlessly at the tile border', () => {
    for (const v of [0.1, 0.5, 0.9]) {
      expect(vnoise(0, v, 8, 2)).toBeCloseTo(vnoise(1, v, 8, 2), 9);
      expect(fbm(v, 0, 4, 4, 2)).toBeCloseTo(fbm(v, 1, 4, 4, 2), 9);
      expect(voronoi(0, v, 5, 3).f1).toBeCloseTo(voronoi(1, v, 5, 3).f1, 9);
    }
  });
});

describe('texture generation', () => {
  it('rejects invalid sizes', () => {
    const p = { type: 'paint' } as const;
    for (const s of [0, -8, 3.5, Number.NaN, 5000]) expect(() => generatePixels(p, '#ffffff', s)).toThrow(RangeError);
  });

  it('rejects invalid colors', () => {
    expect(() => generatePixels({ type: 'paint' }, 'red', 8)).toThrow();
  });

  it('produces opaque, finite, seamless pixels for every material', () => {
    const size = 64;
    for (const def of MATERIAL_DEFS) {
      if (def.pattern.type === 'none') continue;
      const px = generatePixels(def.pattern, def.baseColor, size);
      expect(px.albedo.length).toBe(size * size * 4);
      for (let i = 3; i < px.albedo.length; i += 4) if (px.albedo[i] !== 255) throw new Error(`${def.id} alpha`);
      // seam across the wrap must look like any other neighbouring column/row (no visible tile edge)
      let typicalX = 0;
      let typicalY = 0;
      for (let i = 0; i < size - 1; i++) {
        typicalX = Math.max(typicalX, colDiff(px.albedo, size, i, i + 1));
        typicalY = Math.max(typicalY, rowDiff(px.albedo, size, i, i + 1));
      }
      expect(colDiff(px.albedo, size, size - 1, 0), `${def.id} x-seam`).toBeLessThanOrEqual(typicalX + 1);
      expect(rowDiff(px.albedo, size, size - 1, 0), `${def.id} y-seam`).toBeLessThanOrEqual(typicalY + 1);
    }
  });

  it('builds a flat normal map from a flat height field', () => {
    const n = heightToNormal(new Float32Array(16).fill(0.5), 4, 3);
    for (let i = 0; i < 16; i++) {
      expect(n[i * 4]).toBe(128);
      expect(n[i * 4 + 1]).toBe(128);
      expect(n[i * 4 + 2]).toBe(255);
    }
  });

  it('sizes textures by graphics quality (256 / 512 / 1024)', () => {
    clearLibraryCaches();
    const expected = { low: 256, medium: 512, high: 1024 } as const;
    for (const q of ['low', 'medium', 'high'] as const) {
      const m = createMaterial('paint-white', q) as THREE.MeshStandardMaterial;
      expect((m.map?.image as { width: number } | undefined)?.width, q).toBe(expected[q]);
      m.dispose();
    }
    clearLibraryCaches();
  });
});
