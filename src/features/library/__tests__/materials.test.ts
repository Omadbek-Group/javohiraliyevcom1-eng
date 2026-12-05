// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { GraphicsQuality } from '../../../core/settings';

// Small textures so every material × every tier builds fast; real tier sizes are covered in textures.test.ts.
vi.mock('../../../core/graphics', async (orig) => {
  const real = await orig<typeof import('../../../core/graphics')>();
  const shrink = (q: GraphicsQuality) => ({ ...real.GRAPHICS_PRESETS[q], textureSize: q === 'low' ? 8 : q === 'medium' ? 16 : 32 });
  return { ...real, GRAPHICS_PRESETS: { low: shrink('low'), medium: shrink('medium'), high: shrink('high') } };
});

const { clearLibraryCaches, createMaterial, getMaterialCatalog, libraryTextureCacheSize, UnknownMaterialError } = await import('../api');

const QUALITIES: readonly GraphicsQuality[] = ['low', 'medium', 'high'];

describe('material catalog', () => {
  const catalog = getMaterialCatalog();

  it('covers every requested material family with unique ids', () => {
    expect(new Set(catalog.map((m) => m.id)).size).toBe(catalog.length);
    const kinds = new Set(catalog.map((m) => m.kind));
    for (const k of ['brick', 'wood', 'concrete', 'marble', 'granite', 'tile', 'laminate', 'wallpaper', 'glass', 'metal', 'roofing', 'paint', 'plaster', 'grass', 'water', 'stone']) {
      expect(kinds.has(k as never), k).toBe(true);
    }
    expect(catalog.filter((m) => m.kind === 'wallpaper').length).toBeGreaterThanOrEqual(3);
    expect(catalog.filter((m) => m.kind === 'roofing').length).toBeGreaterThanOrEqual(3);
    expect(catalog.filter((m) => m.kind === 'paint').length).toBeGreaterThanOrEqual(6);
  });

  it('has valid physical parameters', () => {
    for (const m of catalog) {
      expect(m.surfaces.length, m.id).toBeGreaterThan(0);
      expect(m.baseColor, m.id).toMatch(/^#[0-9A-F]{6}$/i);
      expect(m.tileSizeM, m.id).toBeGreaterThan(0);
      expect(m.roughness >= 0 && m.roughness <= 1 && m.metalness >= 0 && m.metalness <= 1, m.id).toBe(true);
    }
  });

  for (const q of QUALITIES) {
    it(`builds every material at ${q} quality with the right maps`, () => {
      for (const m of catalog) {
        const mat = createMaterial(m.id, q) as THREE.MeshStandardMaterial;
        expect(mat).toBeInstanceOf(THREE.MeshStandardMaterial);
        expect(mat.userData.materialId).toBe(m.id);
        if (m.kind === 'glass') {
          expect(mat.transparent, m.id).toBe(true);
          expect(mat.map, m.id).toBeNull();
          continue;
        }
        expect(mat.map, m.id).not.toBeNull();
        expect(mat.map?.colorSpace).toBe(THREE.SRGBColorSpace);
        expect(mat.map?.repeat.x).toBeCloseTo(1 / m.tileSizeM, 6);
        expect(mat.map?.wrapS).toBe(THREE.RepeatWrapping);
        expect(Boolean(mat.normalMap), `${m.id} normal`).toBe(q !== 'low');
        if (mat.normalMap) expect(mat.normalMap.colorSpace).toBe(THREE.NoColorSpace);
        expect(Boolean(mat.roughnessMap), `${m.id} roughness`).toBe(q === 'high');
        mat.dispose();
      }
    });
  }

  it('creates new materials but shares the generated textures', () => {
    const a = createMaterial('brick-red', 'medium') as THREE.MeshStandardMaterial;
    const b = createMaterial('brick-red', 'medium') as THREE.MeshStandardMaterial;
    expect(a).not.toBe(b);
    expect(a.map).toBe(b.map);
    a.dispose();
    b.dispose();
  });

  it('throws a typed error for unknown or user material refs', () => {
    expect(() => createMaterial('user:123', 'low')).toThrow(UnknownMaterialError);
    expect(() => createMaterial('', 'low')).toThrow(UnknownMaterialError);
  });

  it('frees the texture cache on demand', () => {
    createMaterial('tile-white', 'low').dispose();
    expect(libraryTextureCacheSize()).toBeGreaterThan(0);
    clearLibraryCaches();
    expect(libraryTextureCacheSize()).toBe(0);
  });
});
