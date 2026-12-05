// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createFurnitureObject, disposeLibraryObject, getFurnitureCatalog, UnknownFurnitureError } from '../api';
import { FURNITURE_CATEGORIES } from '../furniture/catalog';
import type { GraphicsQuality } from '../../../core/settings';

const QUALITIES: readonly GraphicsQuality[] = ['low', 'medium', 'high'];
const TOLERANCE = 0.1;

function meshes(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
  });
  return out;
}

describe('furniture catalog', () => {
  const catalog = getFurnitureCatalog();

  it('has unique ids and at least 3 items in every category', () => {
    expect(new Set(catalog.map((c) => c.id)).size).toBe(catalog.length);
    for (const cat of FURNITURE_CATEGORIES) {
      expect(catalog.filter((c) => c.category === cat).length, cat).toBeGreaterThanOrEqual(3);
    }
  });

  it('declares positive real-world sizes and i18n keys', () => {
    for (const c of catalog) {
      expect(c.size.w > 0 && c.size.d > 0 && c.size.h > 0, c.id).toBe(true);
      expect(c.nameKey.startsWith('furniture.'), c.id).toBe(true);
    }
  });

  it('throws a typed error for unknown ids', () => {
    expect(() => createFurnitureObject('nope', 'low')).toThrow(UnknownFurnitureError);
  });

  for (const q of QUALITIES) {
    it(`builds every item at ${q} quality with a bounding box matching its declared size (±10%)`, () => {
      const problems: string[] = [];
      const off = (actual: number, declared: number) => Math.abs(actual - declared) / declared > TOLERANCE;
      for (const c of catalog) {
        const obj = createFurnitureObject(c.id, q);
        const box = new THREE.Box3().setFromObject(obj);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const label = `${c.id}@${q} got ${size.x.toFixed(3)}×${size.z.toFixed(3)}×${size.y.toFixed(3)} min.y=${box.min.y.toFixed(3)} c=(${center.x.toFixed(3)},${center.z.toFixed(3)})`;
        const bad =
          off(size.x, c.size.w) || off(size.z, c.size.d) || off(size.y, c.size.h) ||
          // origin = footprint center on the floor
          Math.abs(box.min.y) > 0.01 || Math.abs(center.x) > c.size.w * TOLERANCE || Math.abs(center.z) > c.size.d * TOLERANCE;
        if (bad) problems.push(label);
        disposeLibraryObject(obj);
      }
      expect(problems).toEqual([]);
    });
  }

  it('produces finite geometry, one merged mesh per finish', () => {
    for (const c of catalog) {
      const obj = createFurnitureObject(c.id, 'medium');
      const list = meshes(obj);
      expect(list.length, c.id).toBeGreaterThan(0);
      expect(new Set(list.map((m) => m.name)).size, c.id).toBe(list.length);
      for (const m of list) {
        const pos = m.geometry.getAttribute('position');
        const arr = pos.array as Float32Array;
        for (let i = 0; i < arr.length; i++) {
          if (!Number.isFinite(arr[i])) throw new Error(`${c.id}/${m.name}: NaN at ${i}`);
        }
        expect(m.geometry.getAttribute('normal'), c.id).toBeDefined();
      }
      disposeLibraryObject(obj);
    }
  });

  it('uses fewer triangles on low quality than on high', () => {
    const tris = (o: THREE.Object3D) => meshes(o).reduce((s, m) => s + m.geometry.getAttribute('position').count / 3, 0);
    for (const id of ['sofa-3', 'tree-fruit', 'lamp-chandelier', 'chair-office']) {
      const low = createFurnitureObject(id, 'low');
      const high = createFurnitureObject(id, 'high');
      expect(tris(low), id).toBeLessThan(tris(high));
      disposeLibraryObject(low);
      disposeLibraryObject(high);
    }
  });

  it('returns a new object each call and disposes geometries and materials', () => {
    const a = createFurnitureObject('bed-double', 'medium');
    const b = createFurnitureObject('bed-double', 'medium');
    expect(a).not.toBe(b);
    const list = meshes(a);
    const geoSpies = list.map((m) => vi.spyOn(m.geometry, 'dispose'));
    const matSpies = list.map((m) => vi.spyOn(m.material as THREE.Material, 'dispose'));
    disposeLibraryObject(a);
    geoSpies.forEach((s) => expect(s).toHaveBeenCalledOnce());
    matSpies.forEach((s) => expect(s).toHaveBeenCalledOnce());
    disposeLibraryObject(b);
  });
});
