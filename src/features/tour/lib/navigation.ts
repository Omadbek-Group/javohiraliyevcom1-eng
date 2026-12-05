import { boundingBox, distance, pointInPolygon, pointOnWall, polygonCentroid, wallNormal } from '../../../core/geometry';
import type { Floor, HouseModel, Room, Stair, Vec2 } from '../../../core/model';
import { isWalkableOpening } from './collision';

/** Floors sorted bottom → top. */
export const sortedFloors = (house: HouseModel): Floor[] => [...house.floors].sort((a, b) => a.level - b.level);

/** True when the model has something to walk in (at least one wall or room). */
export const isWalkable = (house: HouseModel | null | undefined): house is HouseModel =>
  Boolean(house && house.floors.length > 0 && (house.walls.length > 0 || house.rooms.some((r) => r.polygon.length >= 3)));

/** A point guaranteed inside the room polygon (centroid when it is inside, else a grid search). */
export function roomInteriorPoint(room: Pick<Room, 'polygon'>): Vec2 {
  const c = polygonCentroid(room.polygon);
  if (pointInPolygon(c, room.polygon)) return c;
  const bb = boundingBox(room.polygon);
  if (!bb) return c;
  const N = 12;
  let best: Vec2 | null = null;
  let bestD = Infinity;
  for (let i = 1; i < N; i += 1) {
    for (let j = 1; j < N; j += 1) {
      const p = { x: bb.minX + ((bb.maxX - bb.minX) * i) / N, y: bb.minY + ((bb.maxY - bb.minY) * j) / N };
      if (!pointInPolygon(p, room.polygon)) continue;
      const d = distance(p, c);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
  }
  return best ?? c;
}

export const roomAt = (house: HouseModel, floorId: string, p: Vec2): Room | null =>
  house.rooms.find((r) => r.floorId === floorId && r.polygon.length >= 3 && pointInPolygon(p, r.polygon)) ?? null;

export interface Spawn {
  floorId: string;
  pos: Vec2;
  yaw: number;
}

const SPAWN_PREFERENCE = ['hall', 'corridor', 'living'];

/** Start position: a hall / living room on the lowest floor, else the first room, else the plan center. */
export function spawnPoint(house: HouseModel): Spawn | null {
  const floors = sortedFloors(house);
  for (const f of floors) {
    const rooms = house.rooms.filter((r) => r.floorId === f.id && r.polygon.length >= 3);
    const pick = SPAWN_PREFERENCE.map((k) => rooms.find((r) => r.kind === k)).find(Boolean) ?? rooms[0];
    if (pick) return { floorId: f.id, pos: roomInteriorPoint(pick), yaw: 0 };
  }
  const first = floors[0];
  if (!first) return null;
  const pts = house.walls.filter((w) => w.floorId === first.id).flatMap((w) => [w.start, w.end]);
  const bb = boundingBox(pts);
  if (!bb) return null;
  return { floorId: first.id, pos: { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 }, yaw: 0 };
}

/** Unit vector along the stair's climbing direction (plan). */
export const stairDirection = (s: Pick<Stair, 'rotation'>): Vec2 => ({ x: Math.cos(s.rotation), y: Math.sin(s.rotation) });

/** Whether p is on (or within `margin` of) the stair footprint. */
export function onStairFootprint(s: Stair, p: Vec2, margin = 0.4): boolean {
  const d = stairDirection(s);
  const rx = p.x - s.position.x;
  const ry = p.y - s.position.y;
  const along = rx * d.x + ry * d.y;
  const across = -rx * d.y + ry * d.x;
  return Math.abs(along) <= s.length / 2 + margin && Math.abs(across) <= s.width / 2 + margin;
}

export interface StairMove {
  direction: 'up' | 'down';
  targetFloorId: string;
  target: Vec2;
}

const STEP_OFF = 0.6;

/**
 * Where a stair is left, in its own frame (along = climbing direction, across = its left side), per kind.
 * Straight: off the far end. L-shape: the second flight turns left at the far end, so step off that side.
 * U-shape: the second flight climbs back along the left half, so the top is at the start end on that side.
 * Spiral: one full turn, so the top is above the start. The bottom of every kind is at the start end
 * (a U-shape starts on its right half).
 */
function stairExit(s: Stair, end: 'top' | 'bottom'): { along: number; across: number } {
  const startEnd = -(s.length / 2 + STEP_OFF);
  if (end === 'bottom') return { along: startEnd, across: s.kind === 'u-shape' ? -s.width / 4 : 0 };
  switch (s.kind) {
    case 'l-shape':
      return { along: s.length / 2 - Math.min(s.width, s.length) / 2, across: s.width / 2 + STEP_OFF };
    case 'u-shape':
      return { along: startEnd, across: s.width / 4 };
    case 'spiral':
      return { along: startEnd, across: 0 };
    default:
      return { along: s.length / 2 + STEP_OFF, across: 0 };
  }
}

/** Stair exit in plan, moved into the nearest room of the target floor when it would land outside every room. */
function stairTarget(house: HouseModel, s: Stair, end: 'top' | 'bottom', targetFloorId: string): Vec2 {
  const d = stairDirection(s);
  const { along, across } = stairExit(s, end);
  const target = { x: s.position.x + d.x * along - d.y * across, y: s.position.y + d.y * along + d.x * across };
  if (roomAt(house, targetFloorId, target)) return target;
  const candidates = house.rooms.filter((r) => r.floorId === targetFloorId && r.polygon.length >= 3).map(roomInteriorPoint);
  // a floor without rooms has nothing better to offer than the computed exit
  if (!candidates.length) return target;
  return candidates.reduce((best, p) => (distance(p, s.position) < distance(best, s.position) ? p : best));
}

/** Stairs available at the walker's position: up (stair starts on this floor) or down (stair from the floor below). */
export function stairMoveAt(house: HouseModel, floorId: string, p: Vec2): StairMove | null {
  const floors = sortedFloors(house);
  const idx = floors.findIndex((f) => f.id === floorId);
  if (idx < 0) return null;
  const above = floors[idx + 1];
  const below = floors[idx - 1];
  for (const s of house.stairs) {
    if (!onStairFootprint(s, p)) continue;
    if (above && s.floorId === floorId) return { direction: 'up', targetFloorId: above.id, target: stairTarget(house, s, 'top', above.id) };
    if (below && s.floorId === below.id) return { direction: 'down', targetFloorId: below.id, target: stairTarget(house, s, 'bottom', below.id) };
  }
  return null;
}

/**
 * Walk-through route over one floor: room centers connected through door centers (depth-first,
 * returning through the same doors), so the camera never passes through walls.
 */
export function walkthroughWaypoints(house: HouseModel, floorId: string, startRoomId?: string): Vec2[] {
  const rooms = house.rooms.filter((r) => r.floorId === floorId && r.polygon.length >= 3);
  if (!rooms.length) return [];
  const links = new Map<string, { to: string; door: Vec2 }[]>(rooms.map((r) => [r.id, []]));
  for (const o of house.openings) {
    if (!isWalkableOpening(o)) continue;
    const w = house.walls.find((x) => x.id === o.wallId && x.floorId === floorId);
    if (!w) continue;
    const c = pointOnWall(w, o.offset);
    const n = wallNormal(w);
    const k = w.thickness / 2 + 0.3;
    const a = rooms.find((r) => pointInPolygon({ x: c.x + n.x * k, y: c.y + n.y * k }, r.polygon));
    const b = rooms.find((r) => pointInPolygon({ x: c.x - n.x * k, y: c.y - n.y * k }, r.polygon));
    if (!a || !b || a.id === b.id) continue;
    links.get(a.id)?.push({ to: b.id, door: c });
    links.get(b.id)?.push({ to: a.id, door: c });
  }
  const start = rooms.find((r) => r.id === startRoomId) ?? rooms[0];
  if (!start) return [];
  const centers = new Map(rooms.map((r) => [r.id, roomInteriorPoint(r)]));
  const out: Vec2[] = [];
  const seen = new Set<string>();
  const visit = (id: string) => {
    seen.add(id);
    const here = centers.get(id) as Vec2;
    out.push(here);
    for (const l of links.get(id) ?? []) {
      if (seen.has(l.to)) continue;
      out.push(l.door);
      visit(l.to);
      out.push(l.door, here);
    }
  };
  visit(start.id);
  // drop the trailing return trip back to the start
  while (out.length > 1 && seen.size > 1) {
    const last = out[out.length - 1] as Vec2;
    const firstVisitIndex = out.findIndex((p) => p === last);
    if (firstVisitIndex === out.length - 1) break;
    out.pop();
  }
  return out;
}
