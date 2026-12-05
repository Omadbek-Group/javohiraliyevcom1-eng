import { boundingBox, pointInPolygon, wallNormal } from '../../core/geometry';
import type { HouseModel, MaterialAssignments, Room, SiteFeature, SiteFeatureKind, Wall } from '../../core/model';
import type { MaterialCatalogItem, MaterialSurface } from './types';

/** Pure helpers that apply library MATERIALS to a HouseModel (immutable updates). */

export type AssignmentTarget = keyof MaterialAssignments;

/** Where a material goes: a whole-house slot, or one site feature (lawn, pool, driveway…). */
export type MaterialTarget = { kind: 'house'; slot: AssignmentTarget } | { kind: 'site'; featureId: string };

export class MissingSiteFeatureError extends Error {
  constructor(id: string) {
    super(`Site feature not found: ${id}`);
    this.name = 'MissingSiteFeatureError';
  }
}

/** Which whole-house material slot each catalog surface can fill. */
export const TARGET_SURFACE: Readonly<Record<AssignmentTarget, MaterialSurface>> = {
  facade: 'facade',
  interiorWalls: 'wall',
  floors: 'floor',
  ceilings: 'ceiling',
  roof: 'roof',
};

export const ASSIGNMENT_TARGETS: readonly AssignmentTarget[] = ['facade', 'interiorWalls', 'floors', 'ceilings', 'roof'];

export const targetsFor = (item: MaterialCatalogItem): AssignmentTarget[] =>
  ASSIGNMENT_TARGETS.filter((t) => item.surfaces.includes(TARGET_SURFACE[t]));

/** Site feature kinds a ground material suits: grass → green areas, water → pools, the rest → paving. */
export function siteKindsFor(item: MaterialCatalogItem): readonly SiteFeatureKind[] {
  if (!item.surfaces.includes('ground')) return [];
  if (item.kind === 'grass') return ['lawn', 'garden', 'yard'];
  if (item.kind === 'water') return ['pool'];
  return ['driveway', 'terrace', 'yard'];
}

export function siteTargets(house: HouseModel, item: MaterialCatalogItem): SiteFeature[] {
  const kinds = siteKindsFor(item);
  return house.site.features.filter((f) => kinds.includes(f.kind));
}

/* ------------------------------------------------------------------ per-room / per-wall overrides */

type RoomField = 'floorMaterial' | 'ceilingMaterial' | 'wallMaterial';
const ROOM_FIELD: Partial<Record<AssignmentTarget, RoomField>> = { floors: 'floorMaterial', ceilings: 'ceilingMaterial', interiorWalls: 'wallMaterial' };

type Side = 'left' | 'right';
const PROBE = 0.05;

/** Side of an exterior wall that faces outside: the one not inside a room, else away from the footprint center. */
export function outerSide(house: HouseModel, wall: Wall): Side {
  const n = wallNormal(wall);
  const mid = { x: (wall.start.x + wall.end.x) / 2, y: (wall.start.y + wall.end.y) / 2 };
  const d = wall.thickness / 2 + PROBE;
  const rooms = house.rooms.filter((r) => r.floorId === wall.floorId && r.polygon.length >= 3);
  const inRoom = (p: { x: number; y: number }) => rooms.some((r) => pointInPolygon(p, r.polygon));
  const leftIn = inRoom({ x: mid.x + n.x * d, y: mid.y + n.y * d });
  const rightIn = inRoom({ x: mid.x - n.x * d, y: mid.y - n.y * d });
  if (leftIn !== rightIn) return leftIn ? 'right' : 'left';
  const box = boundingBox(house.walls.filter((w) => w.floorId === wall.floorId).flatMap((w) => [w.start, w.end]));
  if (!box) return 'left';
  const c = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  return n.x * (c.x - mid.x) + n.y * (c.y - mid.y) > 0 ? 'right' : 'left';
}

/** Wall sides whose own finish overrides the given whole-house slot. */
function overriddenSides(house: HouseModel, wall: Wall, slot: AssignmentTarget): Side[] {
  if (slot !== 'facade' && slot !== 'interiorWalls') return [];
  if (wall.kind !== 'exterior') return slot === 'interiorWalls' ? ['left', 'right'] : [];
  const outer = outerSide(house, wall);
  return [slot === 'facade' ? outer : outer === 'left' ? 'right' : 'left'];
}

function withoutRoomField(room: Room, field: RoomField): Room {
  const { [field]: _removed, ...rest } = room;
  return rest;
}

function withoutSides(wall: Wall, sides: readonly Side[]): Wall {
  const materials = { ...wall.materials };
  sides.forEach((s) => delete materials[s]);
  return { ...wall, materials };
}

/** How many rooms/walls/roof have their own finish that applying `slot` would replace. */
export function countOverrides(house: HouseModel, slot: AssignmentTarget): number {
  const field = ROOM_FIELD[slot];
  const rooms = field ? house.rooms.filter((r) => r[field] != null).length : 0;
  const walls = house.walls.filter((w) => overriddenSides(house, w, slot).some((s) => w.materials[s] != null)).length;
  const roof = slot === 'roof' && house.roof?.materialId != null ? 1 : 0;
  return rooms + walls + roof;
}

/**
 * Sets a whole-house finish AND clears the per-room / per-wall / roof overrides of that slot, so the
 * change is visible everywhere (the picker shows how many overrides will be replaced).
 */
export function applyMaterialToHouse(house: HouseModel, materialId: string, target: AssignmentTarget, now = Date.now()): HouseModel {
  const field = ROOM_FIELD[target];
  const rooms = field ? house.rooms.map((r) => (r[field] != null ? withoutRoomField(r, field) : r)) : house.rooms;
  const walls = house.walls.map((w) => {
    const sides = overriddenSides(house, w, target).filter((s) => w.materials[s] != null);
    return sides.length ? withoutSides(w, sides) : w;
  });
  const roof = target === 'roof' && house.roof?.materialId != null ? { ...house.roof, materialId: undefined } : house.roof;
  return { ...house, rooms, walls, roof, materials: { ...house.materials, [target]: materialId }, meta: { ...house.meta, updatedAt: now } };
}

export function applyMaterialToSiteFeature(house: HouseModel, materialId: string, featureId: string, now = Date.now()): HouseModel {
  if (!house.site.features.some((f) => f.id === featureId)) throw new MissingSiteFeatureError(featureId);
  const features = house.site.features.map((f) => (f.id === featureId ? { ...f, materialId } : f));
  return { ...house, site: { ...house.site, features }, meta: { ...house.meta, updatedAt: now } };
}

export const applyMaterialTarget = (house: HouseModel, materialId: string, target: MaterialTarget, now = Date.now()): HouseModel =>
  target.kind === 'house' ? applyMaterialToHouse(house, materialId, target.slot, now) : applyMaterialToSiteFeature(house, materialId, target.featureId, now);
