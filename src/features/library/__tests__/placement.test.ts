// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createEmptyHouse, createFloor } from '../../../core/geometry';
import type { HouseModel, Room } from '../../../core/model';
import { getFurnitureCatalog, getMaterialCatalog } from '../api';
import {
  addFurnitureToHouse,
  applyMaterialToHouse,
  applyMaterialToSiteFeature,
  countOverrides,
  defaultPosition,
  MissingSiteFeatureError,
  NoFloorError,
  pickFloor,
  siteTargets,
  targetsFor,
} from '../placement';

const furniture = (id: string) => {
  const f = getFurnitureCatalog().find((c) => c.id === id);
  if (!f) throw new Error(id);
  return f;
};

function room(id: string, floorId: string, w: number, h: number, x = 0): Room {
  return { id, floorId, name: id, kind: 'living', polygon: [{ x, y: 0 }, { x: x + w, y: 0 }, { x: x + w, y: h }, { x, y: h }] };
}

function house(): HouseModel {
  const base = createEmptyHouse('t');
  const ground = { ...createFloor(0, 0), id: 'g' };
  const upper = { ...createFloor(1, 3), id: 'u' };
  return { ...base, floors: [upper, ground], rooms: [room('small', 'g', 2, 2), room('big', 'g', 4, 6, 3)] };
}

describe('placement', () => {
  it('picks the requested floor, otherwise the ground floor', () => {
    const h = house();
    expect(pickFloor(h, 'u').id).toBe('u');
    expect(pickFloor(h, 'missing').id).toBe('g');
    expect(pickFloor(h).id).toBe('g');
    expect(() => pickFloor({ ...h, floors: [] })).toThrow(NoFloorError);
  });

  it('puts indoor items at the largest room centroid and outdoor items in front of the footprint', () => {
    const h = house();
    expect(defaultPosition(h, 'g', furniture('sofa-2'))).toEqual({ x: 5, y: 3 });
    const tree = furniture('tree-deciduous');
    const p = defaultPosition(h, 'g', tree);
    expect(p.x).toBeCloseTo(3.5);
    expect(p.y).toBeCloseTo(6 + 2 + tree.size.d / 2);
    expect(defaultPosition(h, 'u', furniture('sofa-2'))).toEqual({ x: 0, y: 0 });
  });

  it('adds furniture immutably with mount height as elevation', () => {
    const h = house();
    const snapshot = JSON.stringify(h);
    const { house: next, placement } = addFurnitureToHouse(h, furniture('ac-split'), { now: 42 });
    expect(JSON.stringify(h)).toBe(snapshot);
    expect(next.furniture).toHaveLength(1);
    expect(placement).toMatchObject({ catalogId: 'ac-split', floorId: 'g', elevation: 2 });
    // wall item snaps to the nearest edge of room "big" (x = 7) and faces into the room (-x)
    expect(placement.rotation).toBeCloseTo(-Math.PI / 2);
    expect(placement.position.x).toBeCloseTo(7 - 0.2 / 2);
    expect(placement.position.y).toBeCloseTo(3);
    expect(next.meta.updatedAt).toBe(42);
    const sofa = addFurnitureToHouse(h, furniture('sofa-2')).placement;
    expect(sofa).toMatchObject({ elevation: 0, rotation: 0, position: { x: 5, y: 3 } });
  });

  it('hangs ceiling lights from the real ceiling height', () => {
    const h = house();
    const tall = { ...h, floors: h.floors.map((f) => (f.id === 'g' ? { ...f, height: 3.0 } : f)) };
    expect(addFurnitureToHouse(tall, furniture('lamp-flush')).placement.elevation).toBeCloseTo(2.9);
    expect(addFurnitureToHouse(h, furniture('lamp-pendant')).placement.elevation).toBeCloseTo(2.8 - 0.7);
  });

  it('applies whole-house materials immutably', () => {
    const h = house();
    const next = applyMaterialToHouse(h, 'roof-clay', 'roof', 7);
    expect(next.materials.roof).toBe('roof-clay');
    expect(h.materials.roof).toBeUndefined();
    expect(next.meta.updatedAt).toBe(7);
  });

  it('counts and clears per-room overrides of the applied slot only', () => {
    const base = house();
    const h = { ...base, rooms: base.rooms.map((r) => (r.id === 'small' ? { ...r, floorMaterial: 'tile-white', wallMaterial: 'paint-white' } : r)) };
    expect(countOverrides(h, 'floors')).toBe(1);
    expect(countOverrides(h, 'ceilings')).toBe(0);
    const next = applyMaterialToHouse(h, 'laminate-oak', 'floors');
    expect(next.rooms.find((r) => r.id === 'small')).not.toHaveProperty('floorMaterial');
    expect(next.rooms.find((r) => r.id === 'small')?.wallMaterial).toBe('paint-white');
    expect(countOverrides(next, 'floors')).toBe(0);
    expect(h.rooms[0]?.floorMaterial).toBe('tile-white');
  });

  it('applies ground materials to matching site features only', () => {
    const base = house();
    const lawn = { id: 'l1', kind: 'lawn' as const, polygon: [] };
    const pool = { id: 'p1', kind: 'pool' as const, polygon: [] };
    const h = { ...base, site: { ...base.site, features: [lawn, pool] } };
    const grass = getMaterialCatalog().find((m) => m.id === 'grass-lawn')!;
    expect(siteTargets(h, grass).map((f) => f.id)).toEqual(['l1']);
    const next = applyMaterialToSiteFeature(h, 'grass-lawn', 'l1', 5);
    expect(next.site.features.find((f) => f.id === 'l1')?.materialId).toBe('grass-lawn');
    expect(h.site.features[0]).not.toHaveProperty('materialId');
    expect(() => applyMaterialToSiteFeature(h, 'grass-lawn', 'nope')).toThrow(MissingSiteFeatureError);
  });

  it('maps material surfaces to assignment targets', () => {
    const byId = (id: string) => getMaterialCatalog().find((m) => m.id === id)!;
    expect(targetsFor(byId('roof-clay'))).toEqual(['roof']);
    expect(targetsFor(byId('grass-lawn'))).toEqual([]);
    expect(targetsFor(byId('paint-white'))).toContain('interiorWalls');
  });
});
