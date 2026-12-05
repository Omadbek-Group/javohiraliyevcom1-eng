import { rectPolygon } from '../../../core/geometry';
import type { AiLayout, Vec2 } from '../../../core/model';
import type { Concept, FloorPlan, RoomRect } from '../types';

/** Pure conversion of a validated AI concept into the cross-feature AiLayout (consumed by studio.houseFromLayout). */

const OUTDOOR_KINDS = new Set(['balcony', 'terrace']);
const TOL = 1e-3;

export const isOutdoorRoom = (r: Pick<RoomRect, 'kind'>): boolean => OUTDOOR_KINDS.has(r.kind);

export const roomPolygon = (r: RoomRect): Vec2[] => rectPolygon(r.x, r.y, r.width, r.depth);

/** Parameter t (0..1) of p on segment a→b when p lies on it (strictly inside), else null. */
function interiorParam(p: Vec2, a: Vec2, b: Vec2): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < TOL * TOL) return null;
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  const len = Math.sqrt(len2);
  if (t * len <= TOL || (1 - t) * len <= TOL) return null;
  const cross = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
  return cross <= TOL ? t : null;
}

/**
 * Adds every vertex of the other polygons that lies inside an edge of `poly` as an extra (collinear) vertex.
 * Rooms of different sizes then share IDENTICAL edge segments, so the wall generator merges them into one
 * interior wall instead of two overlapping walls (and classifies exterior edges correctly).
 */
export function splitAtJunctions(poly: readonly Vec2[], others: readonly (readonly Vec2[])[]): Vec2[] {
  const points = others.flat();
  const out: Vec2[] = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length] as Vec2;
    out.push(a);
    const inner = points
      .map((p) => ({ p, t: interiorParam(p, a, b) }))
      .filter((x): x is { p: Vec2; t: number } => x.t !== null)
      .sort((x, y) => x.t - y.t);
    inner.forEach(({ p }) => {
      const last = out[out.length - 1] as Vec2;
      if (Math.hypot(last.x - p.x, last.y - p.y) > TOL) out.push({ x: p.x, y: p.y });
    });
  });
  return out;
}

function floorToLayout(f: FloorPlan): AiLayout['floors'][number] {
  const indoor = f.rooms.filter((r) => !isOutdoorRoom(r));
  const polys = indoor.map(roomPolygon);
  const indoorNames = new Set(indoor.map((r) => r.name.trim()));
  return {
    level: f.level,
    height: f.height,
    rooms: indoor.map((r, i) => ({
      name: r.name.trim(),
      kind: r.kind,
      polygon: splitAtJunctions(polys[i] as Vec2[], polys.filter((_, j) => j !== i)),
    })),
    doors: f.doors
      .filter((d) => indoorNames.has(d.from_room.trim()) && (d.to_room.trim() === 'outside' || indoorNames.has(d.to_room.trim())))
      .map((d) => ({ between: [d.from_room.trim(), d.to_room.trim()] as [string, string], width: d.width })),
    windows: f.windows
      .filter((w) => indoorNames.has(w.room.trim()))
      .map((w) => ({ room: w.room.trim(), wallSide: w.wall_side, width: w.width, height: w.height })),
  };
}

export function conceptToLayout(c: Concept): AiLayout {
  return {
    name: c.title.trim(),
    style: c.exterior_style,
    floors: [...c.floors].sort((a, b) => a.level - b.level).map(floorToLayout),
    roof: { type: c.roof_type, pitchDeg: c.roof_type === 'flat' ? 0 : c.roof_pitch_deg },
    site: { garage: c.has_garage },
  };
}

/** Indoor room area of a concept (m²), balconies/terraces excluded — what the backend compares to the request. */
export const conceptIndoorArea = (c: Concept): number =>
  c.floors.reduce((s, f) => s + f.rooms.filter((r) => !isOutdoorRoom(r)).reduce((a, r) => a + r.width * r.depth, 0), 0);

/** Balconies (upper floors) and terraces of a concept with their floor level. */
export const conceptOutdoorRooms = (c: Concept): { level: number; room: RoomRect }[] =>
  c.floors.flatMap((f) => f.rooms.filter(isOutdoorRoom).map((room) => ({ level: f.level, room })));
