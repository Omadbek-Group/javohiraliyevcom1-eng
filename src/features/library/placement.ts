import { boundingBox, distance, pointInPolygon, polygonArea, polygonCentroid, projectOnSegment, uid, wallNormal } from '../../core/geometry';
import type { Floor, FurniturePlacement, HouseModel, Room, Vec2 } from '../../core/model';
import type { FurnitureCatalogItem } from './types';

/**
 * Pure helpers that put library FURNITURE into a project's HouseModel (immutable updates). The library
 * screen writes the result to IndexedDB; 3D Studio reads it on open, so nothing is kept in memory.
 * Material assignment lives in `placement-materials.ts` (re-exported below).
 *
 * Rotation convention: `placement.rotation` is three.js `object.rotation.y`; the model's front (+Z)
 * then faces plan direction (sin r, cos r).
 */
export * from './placement-materials';

export class NoFloorError extends Error {
  constructor() {
    super('House model has no floors');
    this.name = 'NoFloorError';
  }
}

/** Two placements closer than this (m) count as stacked on the same spot. */
const TAKEN_RADIUS = 0.3;
/** Grid step (m) when looking for a free spot around the default point. */
const SPOT_STEP = 0.6;
const SPOT_RINGS = 3;
/** Gap (m) between neighbouring wall-mounted items along a wall. */
const WALL_GAP = 0.1;

/** The requested floor if it exists, otherwise the ground floor (level 0) or the lowest one. */
export function pickFloor(house: HouseModel, floorId?: string | null): Floor {
  const wanted = floorId ? house.floors.find((f) => f.id === floorId) : undefined;
  if (wanted) return wanted;
  const sorted = [...house.floors].sort((a, b) => Math.abs(a.level) - Math.abs(b.level) || a.level - b.level);
  const first = sorted[0];
  if (!first) throw new NoFloorError();
  return first;
}

/** Floor that yard items stand on: level 0, else the lowest level ≥ 0, else any floor. */
export function groundFloor(house: HouseModel): Floor {
  const above = house.floors.filter((f) => f.level >= 0).sort((a, b) => a.level - b.level)[0];
  return above ?? pickFloor(house);
}

function footprintPoints(house: HouseModel, floorId: string): Vec2[] {
  const walls = house.walls.filter((w) => w.floorId === floorId).flatMap((w) => [w.start, w.end]);
  const rooms = house.rooms.filter((r) => r.floorId === floorId).flatMap((r) => r.polygon);
  return [...walls, ...rooms];
}

function largestRoom(house: HouseModel, floorId: string): Room | null {
  const rooms = house.rooms.filter((r) => r.floorId === floorId && r.polygon.length >= 3);
  return rooms.reduce<Room | null>((best, r) => (!best || polygonArea(r.polygon) > polygonArea(best.polygon) ? r : best), null);
}

/**
 * Starting point: indoor items go to the centroid of the largest room on the floor; outdoor items
 * 2 m in front (+y) of the building footprint. The user then moves them in 3D Studio.
 */
export function defaultPosition(house: HouseModel, floorId: string, item: FurnitureCatalogItem): Vec2 {
  const box = boundingBox(footprintPoints(house, floorId));
  if (item.outdoor) {
    if (!box) return { x: 0, y: 0 };
    return { x: (box.minX + box.maxX) / 2, y: box.maxY + 2 + item.size.d / 2 };
  }
  const room = largestRoom(house, floorId);
  if (room) return polygonCentroid(room.polygon);
  if (box) return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  return { x: 0, y: 0 };
}

interface Segment {
  a: Vec2;
  b: Vec2;
  /** Distance from the segment line to the face the item touches (half wall thickness for centerlines). */
  inset: number;
}

interface Spot {
  position: Vec2;
  rotation: number;
}

const isFree = (p: Vec2, taken: readonly Vec2[]): boolean => taken.every((q) => distance(p, q) >= TAKEN_RADIUS);

/** Snaps to the segment nearest `ref`, on the side facing `ref`; neighbours along the wall when taken. */
function snapToWall(segments: readonly Segment[], ref: Vec2, item: FurnitureCatalogItem, taken: readonly Vec2[]): Spot | null {
  let best: { seg: Segment; len: number; proj: ReturnType<typeof projectOnSegment> } | null = null;
  for (const seg of segments) {
    const len = distance(seg.a, seg.b);
    if (len < 0.01) continue;
    const proj = projectOnSegment(ref, seg.a, seg.b);
    if (!best || proj.distance < best.proj.distance) best = { seg, len, proj };
  }
  if (!best) return null;
  const { seg, len, proj } = best;
  const dir = { x: (seg.b.x - seg.a.x) / len, y: (seg.b.y - seg.a.y) / len };
  const left = wallNormal({ start: seg.a, end: seg.b });
  const facesRef = left.x * (ref.x - proj.point.x) + left.y * (ref.y - proj.point.y) >= 0;
  const n = facesRef ? left : { x: -left.x, y: -left.y };
  const out = seg.inset + item.size.d / 2;
  const half = Math.min(item.size.w / 2, len / 2);
  const clampOffset = (o: number) => Math.min(len - half, Math.max(half, o));
  const at = (o: number): Vec2 => ({ x: seg.a.x + dir.x * o + n.x * out, y: seg.a.y + dir.y * o + n.y * out });
  const rotation = Math.atan2(n.x, n.y);
  const step = item.size.w + WALL_GAP;
  const start = clampOffset(proj.offset);
  for (let i = 0; i <= Math.ceil(len / step) * 2; i++) {
    const k = i % 2 === 0 ? i / 2 : -(i + 1) / 2;
    const o = start + k * step;
    if (o < half - 1e-6 || o > len - half + 1e-6) continue;
    if (isFree(at(o), taken)) return { position: at(o), rotation };
  }
  return { position: at(start), rotation };
}

/** First free point on a grid around `base` (inside `room` when given); `base` if everything is taken. */
function freeSpot(base: Vec2, taken: readonly Vec2[], room: Room | null): Vec2 {
  for (let ring = 0; ring <= SPOT_RINGS; ring++) {
    for (let i = -ring; i <= ring; i++) {
      for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        const p = { x: base.x + i * SPOT_STEP, y: base.y + j * SPOT_STEP };
        if ((!room || pointInPolygon(p, room.polygon)) && isFree(p, taken)) return p;
      }
    }
  }
  return base;
}

function roomEdges(room: Room): Segment[] {
  return room.polygon.map((a, i) => ({ a, b: room.polygon[(i + 1) % room.polygon.length] ?? a, inset: 0 }));
}

function exteriorWalls(house: HouseModel, floorId: string): Segment[] {
  const walls = house.walls.filter((w) => w.floorId === floorId);
  const outer = walls.filter((w) => w.kind === 'exterior');
  return (outer.length ? outer : walls).map((w) => ({ a: w.start, b: w.end, inset: w.thickness / 2 }));
}

/** Position + rotation for a new item: wall items hug the nearest wall, others take a free spot. */
export function placementSpot(house: HouseModel, floorId: string, item: FurnitureCatalogItem): Spot {
  const taken = house.furniture.filter((f) => f.floorId === floorId).map((f) => f.position);
  const base = defaultPosition(house, floorId, item);
  const room = item.outdoor ? null : largestRoom(house, floorId);
  if (item.wallMounted) {
    const segments = item.outdoor ? exteriorWalls(house, floorId) : room ? roomEdges(room) : [];
    const snapped = snapToWall(segments, room ? polygonCentroid(room.polygon) : base, item, taken);
    if (snapped) return snapped;
  }
  return { position: freeSpot(base, taken, room), rotation: 0 };
}

/** Elevation of the object's base: ceiling items hang from the floor's real ceiling. */
export function placementElevation(floor: Floor, item: FurnitureCatalogItem): number {
  if (item.ceilingMounted) return Math.max(0, floor.height - item.size.h);
  return item.mountHeight ?? 0;
}

export function addFurnitureToHouse(
  house: HouseModel,
  item: FurnitureCatalogItem,
  opts: { floorId?: string | null; now?: number } = {},
): { house: HouseModel; placement: FurniturePlacement } {
  // yard items always stand on the ground, whatever floor Studio was showing
  const floor = item.outdoor ? groundFloor(house) : pickFloor(house, opts.floorId);
  const spot = placementSpot(house, floor.id, item);
  const placement: FurniturePlacement = {
    id: uid('furn'),
    catalogId: item.id,
    floorId: floor.id,
    position: spot.position,
    elevation: placementElevation(floor, item),
    rotation: spot.rotation,
    scale: { x: 1, y: 1, z: 1 },
  };
  const now = opts.now ?? Date.now();
  return {
    house: { ...house, furniture: [...house.furniture, placement], meta: { ...house.meta, updatedAt: now } },
    placement,
  };
}
