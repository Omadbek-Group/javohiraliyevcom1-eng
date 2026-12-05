import { pointInPolygon, polygonCentroid, pointOnWall, uid, wallDirection, wallLength, wallNormal } from '../../../core/geometry';
import type {
  Balcony,
  Fence,
  FurniturePlacement,
  HouseModel,
  MaterialAssignments,
  Roof,
  Room,
  SiteFeature,
  SiteFeatureKind,
  Stair,
  Vec2,
} from '../../../core/model';
import { rotateRoom } from './roomOps';
import { deleteOpening, deleteWall, EditError, touch } from './wallOps';
import type { Selection } from './types';

const add = (p: Vec2, d: Vec2): Vec2 => ({ x: p.x + d.x, y: p.y + d.y });
const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
const rotateAround = (p: Vec2, c: Vec2, a: number): Vec2 => {
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
};
const normAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/* ------------------------------------------------------------------ stairs */

export function addStair(house: HouseModel, floorId: string, position: Vec2, kind: Stair['kind'] = 'straight'): { house: HouseModel; id: string } {
  const floor = house.floors.find((f) => f.id === floorId);
  if (!floor) throw new EditError('notFound');
  const rise = floor.height + floor.slabThickness;
  const steps = Math.max(3, Math.round(rise / 0.18));
  const dims = kind === 'u-shape' ? { width: 2.2, length: 2.8 } : kind === 'spiral' ? { width: 1.8, length: 1.8 } : { width: 1.0, length: Math.max(1, steps * 0.27) };
  const stair: Stair = { id: uid('stair'), floorId, kind, position: { ...position }, rotation: 0, steps, ...dims };
  return { house: touch({ ...house, stairs: [...house.stairs, stair] }), id: stair.id };
}

export function updateStair(house: HouseModel, id: string, patch: Partial<Omit<Stair, 'id' | 'floorId'>>): HouseModel {
  const next = { ...patch };
  if (next.width !== undefined && !(next.width >= 0.6 && next.width <= 4)) throw new EditError('invalidValue');
  if (next.length !== undefined && !(next.length >= 0.8 && next.length <= 10)) throw new EditError('invalidValue');
  if (next.steps !== undefined && !(Number.isInteger(next.steps) && next.steps >= 3 && next.steps <= 40)) throw new EditError('invalidValue');
  return touch({ ...house, stairs: house.stairs.map((s) => (s.id === id ? { ...s, ...next } : s)) });
}

/* ------------------------------------------------------------------ balconies */

/** Balcony outside an exterior wall (side that is not inside a room), centered on the wall. */
export function addBalcony(house: HouseModel, wallId: string): { house: HouseModel; id: string } {
  const wall = house.walls.find((w) => w.id === wallId);
  if (!wall) throw new EditError('notFound');
  const len = wallLength(wall);
  const width = Math.min(3, len - 0.4);
  if (width < 0.8) throw new EditError('noSpace');
  const mid = pointOnWall(wall, len / 2);
  const n0 = wallNormal(wall);
  const rooms = house.rooms.filter((r) => r.floorId === wall.floorId);
  const probe = add(mid, { x: n0.x * (wall.thickness / 2 + 0.3), y: n0.y * (wall.thickness / 2 + 0.3) });
  const n = rooms.some((r) => pointInPolygon(probe, r.polygon)) ? { x: -n0.x, y: -n0.y } : n0;
  const d = wallDirection(wall);
  const depth = 1.2;
  const face = wall.thickness / 2;
  const a = { x: mid.x - (d.x * width) / 2 + n.x * face, y: mid.y - (d.y * width) / 2 + n.y * face };
  const b = { x: a.x + d.x * width, y: a.y + d.y * width };
  const polygon = [a, b, add(b, { x: n.x * depth, y: n.y * depth }), add(a, { x: n.x * depth, y: n.y * depth })];
  const balcony: Balcony = { id: uid('balcony'), floorId: wall.floorId, wallId, polygon, railingHeight: 1.0 };
  return { house: touch({ ...house, balconies: [...house.balconies, balcony] }), id: balcony.id };
}

export function updateBalcony(house: HouseModel, id: string, patch: Partial<Pick<Balcony, 'railingHeight' | 'materialId'>>): HouseModel {
  if (patch.railingHeight !== undefined && !(patch.railingHeight >= 0.6 && patch.railingHeight <= 2)) throw new EditError('invalidValue');
  return touch({ ...house, balconies: house.balconies.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
}

/* ------------------------------------------------------------------ site */

export const SITE_DEFAULT_HEIGHT: Partial<Record<SiteFeatureKind, number>> = { garage: 2.8, pool: 1.5, terrace: 0.15 };

export function addSiteFeature(house: HouseModel, kind: SiteFeatureKind, polygon: readonly Vec2[]): { house: HouseModel; id: string } {
  if (polygon.length < 3) throw new EditError('invalidValue');
  const feature: SiteFeature = { id: uid('site'), kind, polygon: polygon.map((p) => ({ ...p })) };
  const height = SITE_DEFAULT_HEIGHT[kind];
  const withHeight = height === undefined ? feature : { ...feature, height };
  return { house: touch({ ...house, site: { ...house.site, features: [...house.site.features, withHeight] } }), id: feature.id };
}

export function updateSiteFeature(house: HouseModel, id: string, patch: Partial<Pick<SiteFeature, 'height' | 'materialId' | 'name' | 'kind'>>): HouseModel {
  if (patch.height !== undefined && !(patch.height > 0 && patch.height <= 6)) throw new EditError('invalidValue');
  return touch({ ...house, site: { ...house.site, features: house.site.features.map((f) => (f.id === id ? { ...f, ...patch } : f)) } });
}

export function setPlot(house: HouseModel, plot: readonly Vec2[] | null): HouseModel {
  if (plot && plot.length < 3) throw new EditError('invalidValue');
  return touch({ ...house, site: { ...house.site, plot: plot ? plot.map((p) => ({ ...p })) : null } });
}

export function addFence(house: HouseModel, points: readonly Vec2[], height = 1.8): { house: HouseModel; id: string } {
  if (points.length < 2) throw new EditError('invalidValue');
  const fence: Fence = { id: uid('fence'), points: points.map((p) => ({ ...p })), height, gates: [] };
  return { house: touch({ ...house, site: { ...house.site, fences: [...house.site.fences, fence] } }), id: fence.id };
}

export function updateFence(house: HouseModel, id: string, patch: Partial<Pick<Fence, 'height' | 'gates' | 'materialId'>>): HouseModel {
  if (patch.height !== undefined && !(patch.height >= 0.3 && patch.height <= 4)) throw new EditError('invalidValue');
  return touch({ ...house, site: { ...house.site, fences: house.site.fences.map((f) => (f.id === id ? { ...f, ...patch } : f)) } });
}

/* ------------------------------------------------------------------ furniture */

export function addFurniture(house: HouseModel, catalogId: string, floorId: string, position: Vec2, rotation = 0, elevation = 0): { house: HouseModel; id: string } {
  const item: FurniturePlacement = {
    id: uid('furniture'),
    catalogId,
    floorId,
    position: { ...position },
    elevation,
    rotation,
    scale: { x: 1, y: 1, z: 1 },
  };
  return { house: touch({ ...house, furniture: [...house.furniture, item] }), id: item.id };
}

/* ------------------------------------------------------------------ roof, rooms, materials */

export const setRoof = (house: HouseModel, roof: Roof | null): HouseModel => {
  if (roof && (!(roof.pitchDeg >= 0 && roof.pitchDeg <= 60) || !(roof.overhang >= 0 && roof.overhang <= 2))) throw new EditError('invalidValue');
  return touch({ ...house, roof });
};

export const updateRoom = (house: HouseModel, id: string, patch: Partial<Pick<Room, 'name' | 'kind' | 'floorMaterial' | 'wallMaterial' | 'ceilingMaterial'>>): HouseModel =>
  touch({ ...house, rooms: house.rooms.map((r) => (r.id === id ? { ...r, ...patch } : r)) });

export const setHouseMaterial = (house: HouseModel, slot: keyof MaterialAssignments, id: string): HouseModel =>
  touch({ ...house, materials: { ...house.materials, [slot]: id } });

export const resolveUnknownRegion = (house: HouseModel, id: string): HouseModel =>
  touch({ ...house, meta: { ...house.meta, unknownRegions: house.meta.unknownRegions.filter((u) => u.id !== id) } });

/* ------------------------------------------------------------------ generic selection actions */

/** Reference point of a movable element (plan), or null when it cannot be moved. */
export function elementAnchor(house: HouseModel, sel: Selection): Vec2 | null {
  switch (sel.kind) {
    case 'furniture':
      return house.furniture.find((f) => f.id === sel.id)?.position ?? null;
    case 'stair':
      return house.stairs.find((s) => s.id === sel.id)?.position ?? null;
    case 'site': {
      const f = house.site.features.find((x) => x.id === sel.id);
      return f ? polygonCentroid(f.polygon) : null;
    }
    case 'balcony': {
      const b = house.balconies.find((x) => x.id === sel.id);
      return b ? polygonCentroid(b.polygon) : null;
    }
    case 'fence': {
      const f = house.site.fences.find((x) => x.id === sel.id);
      return f ? polygonCentroid(f.points) : null;
    }
    case 'room': {
      const r = house.rooms.find((x) => x.id === sel.id);
      return r ? polygonCentroid(r.polygon) : null;
    }
    default:
      return null;
  }
}

/** Moves a free element so its anchor lands on `to`. Walls/openings have dedicated operations. */
export function moveElementTo(house: HouseModel, sel: Selection, to: Vec2): HouseModel {
  const anchor = elementAnchor(house, sel);
  if (!anchor) return house;
  const d = sub(to, anchor);
  if (Math.abs(d.x) < 1e-9 && Math.abs(d.y) < 1e-9) return house;
  switch (sel.kind) {
    case 'furniture':
      return touch({ ...house, furniture: house.furniture.map((f) => (f.id === sel.id ? { ...f, position: { ...to } } : f)) });
    case 'stair':
      return touch({ ...house, stairs: house.stairs.map((s) => (s.id === sel.id ? { ...s, position: { ...to } } : s)) });
    case 'site':
      return touch({ ...house, site: { ...house.site, features: house.site.features.map((f) => (f.id === sel.id ? { ...f, polygon: f.polygon.map((p) => add(p, d)) } : f)) } });
    case 'balcony':
      return touch({ ...house, balconies: house.balconies.map((b) => (b.id === sel.id ? { ...b, polygon: b.polygon.map((p) => add(p, d)) } : b)) });
    case 'fence':
      return touch({ ...house, site: { ...house.site, fences: house.site.fences.map((f) => (f.id === sel.id ? { ...f, points: f.points.map((p) => add(p, d)) } : f)) } });
    default:
      return house;
  }
}

export const canRotate = (sel: Selection | null): boolean => !!sel && ['furniture', 'stair', 'site', 'balcony', 'fence', 'room'].includes(sel.kind);
export const canDuplicate = (sel: Selection | null): boolean => !!sel && ['furniture', 'stair', 'site', 'fence'].includes(sel.kind);

export function rotateElement(house: HouseModel, sel: Selection, delta: number): HouseModel {
  const c = elementAnchor(house, sel);
  if (!c) return house;
  switch (sel.kind) {
    case 'furniture':
      return touch({ ...house, furniture: house.furniture.map((f) => (f.id === sel.id ? { ...f, rotation: normAngle(f.rotation + delta) } : f)) });
    case 'stair':
      return touch({ ...house, stairs: house.stairs.map((s) => (s.id === sel.id ? { ...s, rotation: normAngle(s.rotation + delta) } : s)) });
    case 'site':
      return touch({ ...house, site: { ...house.site, features: house.site.features.map((f) => (f.id === sel.id ? { ...f, polygon: f.polygon.map((p) => rotateAround(p, c, delta)) } : f)) } });
    case 'balcony':
      return touch({ ...house, balconies: house.balconies.map((b) => (b.id === sel.id ? { ...b, polygon: b.polygon.map((p) => rotateAround(p, c, delta)), wallId: undefined } : b)) });
    case 'fence':
      return touch({ ...house, site: { ...house.site, fences: house.site.fences.map((f) => (f.id === sel.id ? { ...f, points: f.points.map((p) => rotateAround(p, c, delta)) } : f)) } });
    case 'room':
      return rotateRoom(house, sel.id, delta);
    default:
      return house;
  }
}

const DUPLICATE_OFFSET: Vec2 = { x: 0.5, y: 0.5 };

export function duplicateElement(house: HouseModel, sel: Selection): { house: HouseModel; selection: Selection } | null {
  switch (sel.kind) {
    case 'furniture': {
      const f = house.furniture.find((x) => x.id === sel.id);
      if (!f) return null;
      const copy = { ...f, id: uid('furniture'), position: add(f.position, DUPLICATE_OFFSET), scale: { ...f.scale } };
      return { house: touch({ ...house, furniture: [...house.furniture, copy] }), selection: { kind: 'furniture', id: copy.id } };
    }
    case 'stair': {
      const s = house.stairs.find((x) => x.id === sel.id);
      if (!s) return null;
      const copy = { ...s, id: uid('stair'), position: add(s.position, { x: s.width + 0.3, y: 0 }) };
      return { house: touch({ ...house, stairs: [...house.stairs, copy] }), selection: { kind: 'stair', id: copy.id } };
    }
    case 'site': {
      const f = house.site.features.find((x) => x.id === sel.id);
      if (!f) return null;
      const copy = { ...f, id: uid('site'), polygon: f.polygon.map((p) => add(p, { x: 1, y: 1 })) };
      return { house: touch({ ...house, site: { ...house.site, features: [...house.site.features, copy] } }), selection: { kind: 'site', id: copy.id } };
    }
    case 'fence': {
      const f = house.site.fences.find((x) => x.id === sel.id);
      if (!f) return null;
      const copy = { ...f, id: uid('fence'), points: f.points.map((p) => add(p, { x: 1, y: 1 })), gates: f.gates.map((g) => ({ ...g })) };
      return { house: touch({ ...house, site: { ...house.site, fences: [...house.site.fences, copy] } }), selection: { kind: 'fence', id: copy.id } };
    }
    default:
      return null;
  }
}

export function deleteElement(house: HouseModel, sel: Selection): HouseModel {
  switch (sel.kind) {
    case 'wall':
      return deleteWall(house, sel.id);
    case 'opening':
      return deleteOpening(house, sel.id);
    case 'furniture':
      return touch({ ...house, furniture: house.furniture.filter((f) => f.id !== sel.id) });
    case 'stair':
      return touch({ ...house, stairs: house.stairs.filter((s) => s.id !== sel.id) });
    case 'balcony':
      return touch({ ...house, balconies: house.balconies.filter((b) => b.id !== sel.id) });
    case 'site':
      return touch({ ...house, site: { ...house.site, features: house.site.features.filter((f) => f.id !== sel.id) } });
    case 'fence':
      return touch({ ...house, site: { ...house.site, fences: house.site.fences.filter((f) => f.id !== sel.id) } });
    case 'unknown':
      return resolveUnknownRegion(house, sel.id);
    case 'room':
      return house; // rooms come from walls: delete a wall to merge rooms
    default:
      return house;
  }
}

/** True when the selection still points at an existing element. */
export function selectionExists(house: HouseModel, sel: Selection): boolean {
  const lists: Record<Selection['kind'], readonly { id: string }[]> = {
    wall: house.walls,
    opening: house.openings,
    room: house.rooms,
    stair: house.stairs,
    balcony: house.balconies,
    site: house.site.features,
    fence: house.site.fences,
    furniture: house.furniture,
    unknown: house.meta.unknownRegions,
  };
  return lists[sel.kind].some((x) => x.id === sel.id);
}
