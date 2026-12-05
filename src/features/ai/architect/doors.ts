import { distance, openingFits, uid, wallHeight } from '../../../core/geometry';
import type { AiLayout, Floor, HouseModel, Opening, Room, Vec2, Wall } from '../../../core/model';

/**
 * Places the AI layout's doors on the walls of a converted HouseModel (studio.houseFromLayout places windows only).
 * A door between two rooms goes in the middle of their longest shared wall run; an entrance ("outside") goes on the
 * room's longest exterior edge. Doors that do not fit are skipped (the user adds them in the Studio editor).
 */

const TOL = 0.02;
const DOOR_HEIGHT = 2.1;
const GARAGE_DOOR_HEIGHT = 2.4;
const END_MARGIN = 0.1;

interface Segment {
  a: Vec2;
  b: Vec2;
}

const edges = (poly: readonly Vec2[]): Segment[] => poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] as Vec2 }));

function onLine(p: Vec2, s: Segment): boolean {
  const len = distance(s.a, s.b);
  if (len < TOL) return false;
  const cross = Math.abs((p.x - s.a.x) * (s.b.y - s.a.y) - (p.y - s.a.y) * (s.b.x - s.a.x)) / len;
  return cross <= TOL;
}

const param = (p: Vec2, s: Segment): number => {
  const dx = s.b.x - s.a.x;
  const dy = s.b.y - s.a.y;
  return ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / (dx * dx + dy * dy);
};

const at = (s: Segment, t: number): Vec2 => ({ x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t });

/** Collinear overlap of two segments (null when not collinear or the overlap is shorter than TOL). */
export function sharedSegment(s: Segment, o: Segment): Segment | null {
  if (!onLine(o.a, s) || !onLine(o.b, s)) return null;
  const t0 = Math.max(0, Math.min(param(o.a, s), param(o.b, s)));
  const t1 = Math.min(1, Math.max(param(o.a, s), param(o.b, s)));
  if (t1 <= t0) return null;
  const seg = { a: at(s, t0), b: at(s, t1) };
  return distance(seg.a, seg.b) > TOL ? seg : null;
}

const midpoint = (s: Segment): Vec2 => ({ x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 });

/** Wall of the floor whose centerline contains point p, with the distance from wall.start. */
function wallAt(walls: readonly Wall[], p: Vec2, exteriorOnly: boolean): { wall: Wall; offset: number } | null {
  for (const wall of walls) {
    if (exteriorOnly && wall.kind !== 'exterior') continue;
    const s = { a: wall.start, b: wall.end };
    const t = param(p, s);
    if (onLine(p, s) && t > 0 && t < 1) return { wall, offset: t * distance(wall.start, wall.end) };
  }
  return null;
}

function candidates(from: Room, to: Room | 'outside', walls: readonly Wall[]): Segment[] {
  if (to === 'outside') {
    return edges(from.polygon).filter((e) => wallAt(walls, midpoint(e), true) !== null);
  }
  const out: Segment[] = [];
  for (const e of edges(from.polygon)) {
    for (const o of edges(to.polygon)) {
      const shared = sharedSegment(e, o);
      if (shared) out.push(shared);
    }
  }
  return out;
}

function placeOne(
  floor: Floor,
  walls: readonly Wall[],
  existing: readonly Opening[],
  from: Room,
  to: Room | 'outside',
  width: number,
): Opening | null {
  const garage = to === 'outside' && from.kind === 'garage';
  const sorted = candidates(from, to, walls).sort((x, y) => distance(y.a, y.b) - distance(x.a, x.b));
  for (const seg of sorted) {
    if (distance(seg.a, seg.b) < width + 2 * END_MARGIN) continue;
    const hit = wallAt(walls, midpoint(seg), to === 'outside');
    if (!hit) continue;
    const door: Opening = {
      id: uid('opening'),
      wallId: hit.wall.id,
      kind: 'door',
      type: garage ? 'garage' : to === 'outside' ? 'entrance' : 'single',
      offset: hit.offset,
      width,
      height: garage ? GARAGE_DOOR_HEIGHT : DOOR_HEIGHT,
      sillHeight: 0,
    };
    const others = existing.filter((o) => o.wallId === hit.wall.id);
    if (openingFits(hit.wall, wallHeight(hit.wall, floor), door, others)) return door;
  }
  return null;
}

/** Returns a NEW model with the layout's doors added. Models that already contain doors are returned unchanged. */
export function addLayoutDoors(house: HouseModel, layout: AiLayout): HouseModel {
  if (house.openings.some((o) => o.kind === 'door')) return house;
  let openings = house.openings;
  for (const lf of layout.floors) {
    const floor = house.floors.find((f) => f.level === lf.level);
    if (!floor) continue;
    const walls = house.walls.filter((w) => w.floorId === floor.id);
    const rooms = house.rooms.filter((r) => r.floorId === floor.id);
    for (const d of lf.doors) {
      const from = rooms.find((r) => r.name === d.between[0]);
      const to = d.between[1] === 'outside' ? 'outside' : rooms.find((r) => r.name === d.between[1]);
      if (!from || !to) continue;
      const door = placeOne(floor, walls, openings, from, to, d.width);
      if (door) openings = [...openings, door];
    }
  }
  return openings === house.openings ? house : { ...house, openings };
}
