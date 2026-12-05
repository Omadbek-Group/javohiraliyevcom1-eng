import {
  distance,
  openingFits,
  openingSpan,
  projectOnSegment,
  uid,
  wallDirection,
  wallHeight,
  wallLength,
  wallNormal,
} from '../../../core/geometry';
import type { Floor, HouseModel, Opening, Vec2, Wall } from '../../../core/model';
import { NODE_TOLERANCE } from './planGraph';
import { syncRooms } from './rooms';
import { MIN_WALL_LENGTH, WALL_THICKNESS, type OpeningPreset } from './types';

/** Thrown when an edit would produce invalid geometry; `code` maps to a studio i18n message. */
export class EditError extends Error {
  constructor(readonly code: 'wallTooShort' | 'openingTooBig' | 'noSpace' | 'notFound' | 'lastFloor' | 'invalidValue') {
    super(code);
    this.name = 'EditError';
  }
}

export const touch = (house: HouseModel): HouseModel => ({ ...house, meta: { ...house.meta, updatedAt: Date.now() } });

const floorOf = (house: HouseModel, floorId: string): Floor | undefined => house.floors.find((f) => f.id === floorId);

function requireWall(house: HouseModel, id: string): Wall {
  const w = house.walls.find((x) => x.id === id);
  if (!w) throw new EditError('notFound');
  return w;
}

/** Opening offsets are clamped into a resized wall; openings that no longer fit are removed. */
function refitOpenings(house: HouseModel, changedWallIds: ReadonlySet<string>): HouseModel {
  const openings: Opening[] = [];
  for (const o of house.openings) {
    if (!changedWallIds.has(o.wallId)) {
      openings.push(o);
      continue;
    }
    const wall = house.walls.find((w) => w.id === o.wallId);
    if (!wall) continue;
    const len = wallLength(wall);
    const half = o.width / 2;
    if (o.width > len - 0.1) continue;
    openings.push({ ...o, offset: Math.min(len - half - 0.05, Math.max(half + 0.05, o.offset)) });
  }
  return { ...house, openings };
}

/** Replace walls, keep openings valid and rooms in sync. */
function commitWalls(house: HouseModel, walls: Wall[], changed: ReadonlySet<string>): HouseModel {
  return touch(syncRooms(refitOpenings({ ...house, walls }, changed)));
}

export function addWall(
  house: HouseModel,
  floorId: string,
  start: Vec2,
  end: Vec2,
  kind: Wall['kind'] = 'exterior',
  thickness: number = WALL_THICKNESS[kind],
): { house: HouseModel; wallId: string } {
  if (distance(start, end) < MIN_WALL_LENGTH) throw new EditError('wallTooShort');
  if (!floorOf(house, floorId)) throw new EditError('notFound');
  const wall: Wall = { id: uid('wall'), floorId, start: { ...start }, end: { ...end }, thickness, height: null, kind, materials: {} };
  return { house: commitWalls(house, [...house.walls, wall], new Set()), wallId: wall.id };
}

/** Rectangle room drawn by two corners: four walls (shared edges with existing walls are skipped). */
export function addRectRoom(house: HouseModel, floorId: string, a: Vec2, b: Vec2, kind: Wall['kind'] = 'interior'): HouseModel {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  if (maxX - minX < MIN_WALL_LENGTH * 4 || maxY - minY < MIN_WALL_LENGTH * 4) throw new EditError('wallTooShort');
  const corners: Vec2[] = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
  const existing = house.walls.filter((w) => w.floorId === floorId);
  const covered = (p: Vec2, q: Vec2) =>
    existing.some((w) => projectOnSegment(p, w.start, w.end).distance < NODE_TOLERANCE && projectOnSegment(q, w.start, w.end).distance < NODE_TOLERANCE);
  const walls = [...house.walls];
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % 4] as Vec2;
    if (covered(p, q)) return;
    walls.push({ id: uid('wall'), floorId, start: p, end: q, thickness: WALL_THICKNESS[kind], height: null, kind, materials: {} });
  });
  return commitWalls(house, walls, new Set());
}

/** Moves all wall endpoints on the floor that sit on `from` (connected corners move together). */
function moveJoint(walls: readonly Wall[], floorId: string, from: Vec2, to: Vec2, changed: Set<string>): Wall[] {
  return walls.map((w) => {
    if (w.floorId !== floorId) return w;
    const s = distance(w.start, from) <= NODE_TOLERANCE;
    const e = distance(w.end, from) <= NODE_TOLERANCE;
    if (!s && !e) return w;
    changed.add(w.id);
    return { ...w, start: s ? { ...to } : w.start, end: e ? { ...to } : w.end };
  });
}

export function moveWallEndpoint(house: HouseModel, wallId: string, which: 'start' | 'end', to: Vec2): HouseModel {
  const wall = requireWall(house, wallId);
  const other = which === 'start' ? wall.end : wall.start;
  if (distance(other, to) < MIN_WALL_LENGTH) throw new EditError('wallTooShort');
  const changed = new Set<string>([wallId]);
  const walls = moveJoint(house.walls, wall.floorId, wall[which], to, changed);
  return commitWalls(house, walls, changed);
}

/**
 * "Devorni surish": slides a wall along its normal. Corners connected to it stretch, and walls that
 * end ON it (T-junctions) slide with it so the plan stays closed.
 */
export function moveWall(house: HouseModel, wallId: string, delta: Vec2): HouseModel {
  const wall = requireWall(house, wallId);
  const n = wallNormal(wall);
  const d = delta.x * n.x + delta.y * n.y;
  if (Math.abs(d) < 1e-6) return house;
  const shift = { x: n.x * d, y: n.y * d };
  const add = (p: Vec2): Vec2 => ({ x: p.x + shift.x, y: p.y + shift.y });
  const changed = new Set<string>([wallId]);
  const onWall = (p: Vec2) => projectOnSegment(p, wall.start, wall.end).distance <= NODE_TOLERANCE;
  const walls = house.walls.map((w) => {
    if (w.floorId !== wall.floorId) return w;
    if (w.id === wallId) return { ...w, start: add(w.start), end: add(w.end) };
    const s = onWall(w.start);
    const e = onWall(w.end);
    if (!s && !e) return w;
    changed.add(w.id);
    return { ...w, start: s ? add(w.start) : w.start, end: e ? add(w.end) : w.end };
  });
  if (walls.some((w) => changed.has(w.id) && wallLength(w) < MIN_WALL_LENGTH)) throw new EditError('wallTooShort');
  return commitWalls(house, walls, changed);
}

/** Changes the length by moving the END point along the wall (connected corners follow). */
export function setWallLength(house: HouseModel, wallId: string, length: number): HouseModel {
  if (!Number.isFinite(length) || length < MIN_WALL_LENGTH) throw new EditError('wallTooShort');
  const wall = requireWall(house, wallId);
  const dir = wallDirection(wall);
  const to = { x: wall.start.x + dir.x * length, y: wall.start.y + dir.y * length };
  return moveWallEndpoint(house, wallId, 'end', to);
}

export function updateWall(house: HouseModel, wallId: string, patch: Partial<Pick<Wall, 'thickness' | 'height' | 'kind' | 'materials' | 'structure'>>): HouseModel {
  requireWall(house, wallId);
  if (patch.thickness !== undefined && !(patch.thickness >= 0.05 && patch.thickness <= 1.5)) throw new EditError('invalidValue');
  if (patch.height !== undefined && patch.height !== null && !(patch.height >= 0.3 && patch.height <= 12)) throw new EditError('invalidValue');
  const walls = house.walls.map((w) => (w.id === wallId ? { ...w, ...patch } : w));
  const next = { ...house, walls };
  // a lower wall may no longer hold its openings
  const wall = walls.find((w) => w.id === wallId) as Wall;
  const floor = floorOf(house, wall.floorId);
  const h = floor ? wallHeight(wall, floor) : Infinity;
  const openings = next.openings.filter((o) => o.wallId !== wallId || o.sillHeight + o.height <= h + 1e-9);
  return touch(syncRooms({ ...next, openings }));
}

export function deleteWall(house: HouseModel, wallId: string): HouseModel {
  requireWall(house, wallId);
  return touch(
    syncRooms({
      ...house,
      walls: house.walls.filter((w) => w.id !== wallId),
      openings: house.openings.filter((o) => o.wallId !== wallId),
      balconies: house.balconies.map((b) => (b.wallId === wallId ? { ...b, wallId: undefined } : b)),
    }),
  );
}

/* ------------------------------------------------------------------ openings */

/** Nearest free offset to `wanted` where an opening of this width fits, or null. */
export function findOpeningOffset(house: HouseModel, wall: Wall, width: number, wanted: number, ignoreId?: string): number | null {
  const len = wallLength(wall);
  const margin = 0.05;
  if (width > len - 2 * margin) return null;
  const others = house.openings.filter((o) => o.wallId === wall.id && o.id !== ignoreId).map(openingSpan);
  const fits = (c: number) => c - width / 2 >= margin && c + width / 2 <= len - margin && others.every(([s, e]) => c + width / 2 <= s || c - width / 2 >= e);
  const step = 0.05;
  for (let k = 0; k <= Math.ceil(len / step); k += 1) {
    for (const c of [wanted + k * step, wanted - k * step]) if (fits(c)) return Math.round(c * 1000) / 1000;
  }
  return null;
}

export function addOpening(house: HouseModel, wallId: string, preset: OpeningPreset, offset: number): { house: HouseModel; openingId: string } {
  const wall = requireWall(house, wallId);
  const floor = floorOf(house, wall.floorId);
  if (!floor) throw new EditError('notFound');
  const h = wallHeight(wall, floor);
  const height = Math.min(preset.height, h - preset.sillHeight - 0.05);
  if (height < 0.3) throw new EditError('openingTooBig');
  const at = findOpeningOffset(house, wall, preset.width, offset);
  if (at === null) throw new EditError(preset.width > wallLength(wall) - 0.1 ? 'openingTooBig' : 'noSpace');
  const opening: Opening = {
    id: uid('opening'),
    wallId,
    kind: preset.kind,
    type: preset.type,
    offset: at,
    width: preset.width,
    height,
    sillHeight: preset.sillHeight,
  };
  return { house: touch({ ...house, openings: [...house.openings, opening] }), openingId: opening.id };
}

/** Validated update: throws EditError when the result would not fit the wall or overlap a neighbour. */
export function updateOpening(house: HouseModel, openingId: string, patch: Partial<Omit<Opening, 'id' | 'wallId'>>): HouseModel {
  const o = house.openings.find((x) => x.id === openingId);
  if (!o) throw new EditError('notFound');
  const next = { ...o, ...patch };
  const wall = requireWall(house, o.wallId);
  const floor = floorOf(house, wall.floorId);
  if (!floor) throw new EditError('notFound');
  if (![next.width, next.height, next.sillHeight, next.offset].every(Number.isFinite)) throw new EditError('invalidValue');
  if (!openingFits(wall, wallHeight(wall, floor), next, house.openings)) {
    throw new EditError(next.width > wallLength(wall) - 0.1 || next.sillHeight + next.height > wallHeight(wall, floor) ? 'openingTooBig' : 'noSpace');
  }
  return touch({ ...house, openings: house.openings.map((x) => (x.id === openingId ? next : x)) });
}

/** Drag along the wall: snaps to the nearest valid offset (never throws). */
export function slideOpening(house: HouseModel, openingId: string, wanted: number): HouseModel {
  const o = house.openings.find((x) => x.id === openingId);
  const wall = o && house.walls.find((w) => w.id === o.wallId);
  if (!o || !wall) return house;
  const at = findOpeningOffset(house, wall, o.width, wanted, o.id);
  if (at === null || Math.abs(at - o.offset) < 1e-6) return house;
  return touch({ ...house, openings: house.openings.map((x) => (x.id === openingId ? { ...x, offset: at } : x)) });
}

export const deleteOpening = (house: HouseModel, openingId: string): HouseModel =>
  touch({ ...house, openings: house.openings.filter((o) => o.id !== openingId) });

/** Wall nearest to a plan point on a floor (within `maxDistance`), with the projection. */
export function nearestWall(house: HouseModel, floorId: string, p: Vec2, maxDistance: number): { wall: Wall; offset: number; distance: number } | null {
  let best: { wall: Wall; offset: number; distance: number } | null = null;
  for (const w of house.walls) {
    if (w.floorId !== floorId) continue;
    const proj = projectOnSegment(p, w.start, w.end);
    if (proj.distance <= maxDistance && (!best || proj.distance < best.distance)) best = { wall: w, offset: proj.offset, distance: proj.distance };
  }
  return best;
}
