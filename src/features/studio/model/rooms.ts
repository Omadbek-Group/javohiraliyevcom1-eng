import { pointInPolygon, polygonArea, polygonCentroid, uid } from '../../../core/geometry';
import type { HouseModel, Room, RoomKind, Vec2 } from '../../../core/model';
import { detectRooms } from './planGraph';

/**
 * Keeps `house.rooms` in sync with the walls: every closed wall loop is a room. Existing rooms keep their
 * id, name, kind and finishes when the new outline still contains them (matched by centroid), so dragging
 * a wall never renames a room.
 */
export function syncRooms(house: HouseModel): HouseModel {
  const rooms: Room[] = [];
  for (const floor of house.floors) {
    const old = house.rooms.filter((r) => r.floorId === floor.id);
    const used = new Set<string>();
    const detected = detectRooms(house.walls.filter((w) => w.floorId === floor.id));
    for (const d of detected) {
      const match = bestMatch(old, d.polygon, used);
      if (match) {
        used.add(match.id);
        rooms.push({ ...match, polygon: d.polygon });
      } else {
        rooms.push({ id: uid('room'), floorId: floor.id, name: '', kind: 'other', polygon: d.polygon });
      }
    }
  }
  if (sameRooms(house.rooms, rooms)) return house;
  return { ...house, rooms };
}

function bestMatch(candidates: readonly Room[], polygon: readonly Vec2[], used: ReadonlySet<string>): Room | null {
  const center = polygonCentroid(polygon);
  let best: Room | null = null;
  let bestScore = -Infinity;
  for (const r of candidates) {
    if (used.has(r.id) || r.polygon.length < 3) continue;
    const contains = pointInPolygon(polygonCentroid(r.polygon), polygon) || pointInPolygon(center, r.polygon);
    if (!contains) continue;
    // prefer the old room whose size is closest to the new one
    const score = -Math.abs(polygonArea(r.polygon) - polygonArea(polygon));
    if (score > bestScore) {
      best = r;
      bestScore = score;
    }
  }
  return best;
}

function sameRooms(a: readonly Room[], b: readonly Room[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((r, i) => {
    const o = b[i];
    return !!o && o.id === r.id && o.polygon.length === r.polygon.length && o.polygon.every((p, k) => p.x === r.polygon[k]?.x && p.y === r.polygon[k]?.y);
  });
}

/** Names rooms detected at the given points (templates, AI layouts). Unlabelled rooms keep their data. */
export function labelRooms(house: HouseModel, labels: readonly { floorId: string; at: Vec2; kind: RoomKind; name?: string }[]): HouseModel {
  const rooms = house.rooms.map((r) => {
    const label = labels.find((l) => l.floorId === r.floorId && pointInPolygon(l.at, r.polygon));
    return label ? { ...r, kind: label.kind, name: label.name ?? r.name } : r;
  });
  return { ...house, rooms };
}

/** Room under a plan point on a floor (smallest wins when rooms overlap). */
export function roomAt(house: HouseModel, floorId: string, p: Vec2): Room | null {
  const hits = house.rooms.filter((r) => r.floorId === floorId && pointInPolygon(p, r.polygon));
  return hits.sort((a, b) => polygonArea(a.polygon) - polygonArea(b.polygon))[0] ?? null;
}
