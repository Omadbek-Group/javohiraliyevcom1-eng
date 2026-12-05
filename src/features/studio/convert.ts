import { createEmptyHouse, distance, uid } from '../../core/geometry';
import type { AiLayout, HouseModel, Opening, Room, RoomScanResult, Vec2, Wall } from '../../core/model';

const WALL_EXTERIOR = 0.3;
const WALL_INTERIOR = 0.12;
const DEFAULT_HEIGHT = 2.7;

const edgeKey = (a: Vec2, b: Vec2): string => {
  const k = (p: Vec2) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`;
  return [k(a), k(b)].sort().join('|');
};

/** Smart Scan → editable single-room model. Low-confidence walls/openings keep their confidence. */
export function houseFromRoomScan(scan: RoomScanResult): HouseModel {
  const base = createEmptyHouse('Scan', 'scan');
  const floor = { ...(base.floors[0] as HouseModel['floors'][number]), height: scan.height ?? DEFAULT_HEIGHT };
  const n = scan.polygon.length;
  const walls: Wall[] = scan.polygon.map((p, i) => ({
    id: uid('wall'),
    floorId: floor.id,
    start: p,
    end: scan.polygon[(i + 1) % n] as Vec2,
    thickness: WALL_INTERIOR,
    height: null,
    kind: 'interior',
    materials: {},
    confidence: scan.edgeConfidence?.[i] ?? scan.confidence,  // results stored before edgeConfidence existed lack it
    ...(scan.colors?.wall ? { color: scan.colors.wall } : {}),
  }));
  const openings: Opening[] = (scan.openings ?? [])
    .filter((o) => walls[o.edgeIndex])
    .map((o) => ({
      id: uid('opening'),
      wallId: (walls[o.edgeIndex] as Wall).id,
      kind: o.kind,
      type: o.kind === 'door' ? 'single' : 'casement',
      offset: o.offset,
      width: o.width,
      height: o.height,
      sillHeight: o.sillHeight,
      confidence: o.confidence,
    }));
  const room: Room = {
    id: uid('room'), floorId: floor.id, name: '', kind: 'other', polygon: scan.polygon,
    ...(scan.colors?.floor ? { floorColor: scan.colors.floor } : {}),
    ...(scan.colors?.ceiling ? { ceilingColor: scan.colors.ceiling } : {}),
  };
  return {
    ...base,
    floors: [floor],
    walls,
    openings,
    rooms: [room],
    meta: {
      ...base.meta,
      confidence: scan.confidence,
      scaleMethod: scan.scaleMethod,
      unknownRegions: scan.unknownRegions.map((r) => ({ ...r, floorId: floor.id })),
    },
  };
}

/**
 * AI Architect layout → editable model. Walls are generated from room edges (shared edges merged once,
 * outer edges = exterior). Doors/windows are placed at edge midpoints. (Studio agent may refine placement.)
 */
export function houseFromLayout(layout: AiLayout): HouseModel {
  const base = createEmptyHouse(layout.name, 'ai');
  let elevation = 0;
  const floors = [...layout.floors]
    .sort((a, b) => a.level - b.level)
    .map((f) => {
      const floor = { id: uid('floor'), name: '', level: f.level, elevation, height: f.height, slabThickness: 0.2 };
      elevation += f.height + floor.slabThickness;
      return floor;
    });
  const walls: Wall[] = [];
  const rooms: Room[] = [];
  const openings: Opening[] = [];
  layout.floors.forEach((lf) => {
    const floor = floors.find((f) => f.level === lf.level);
    if (!floor) return;
    const edgeUse = new Map<string, number>();
    lf.rooms.forEach((r) => r.polygon.forEach((p, i) => {
      const k = edgeKey(p, r.polygon[(i + 1) % r.polygon.length] as Vec2);
      edgeUse.set(k, (edgeUse.get(k) ?? 0) + 1);
    }));
    const made = new Set<string>();
    lf.rooms.forEach((r) => {
      rooms.push({ id: uid('room'), floorId: floor.id, name: r.name, kind: r.kind, polygon: r.polygon });
      r.polygon.forEach((p, i) => {
        const q = r.polygon[(i + 1) % r.polygon.length] as Vec2;
        const k = edgeKey(p, q);
        if (made.has(k) || distance(p, q) < 0.05) return;
        made.add(k);
        const exterior = (edgeUse.get(k) ?? 0) < 2;
        const wall: Wall = {
          id: uid('wall'), floorId: floor.id, start: p, end: q, height: null, materials: {},
          thickness: exterior ? WALL_EXTERIOR : WALL_INTERIOR, kind: exterior ? 'exterior' : 'interior',
        };
        walls.push(wall);
      });
    });
    lf.windows.forEach((w) => {
      const room = lf.rooms.find((r) => r.name === w.room);
      if (!room) return;
      // pick the room's exterior edge facing the requested side (plan y-down: north = min y)
      const candidates = room.polygon.map((p, i) => [p, room.polygon[(i + 1) % room.polygon.length] as Vec2] as const)
        .filter(([a, b]) => (edgeUse.get(edgeKey(a, b)) ?? 0) < 2);
      const score = ([a, b]: readonly [Vec2, Vec2]) => {
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return { north: -mid.y, south: mid.y, east: mid.x, west: -mid.x }[w.wallSide];
      };
      const best = [...candidates].sort((e1, e2) => score(e2) - score(e1))[0];
      const wall = best && walls.find((x) => edgeKey(x.start, x.end) === edgeKey(best[0], best[1]) && x.floorId === floor.id);
      if (!wall) return;
      const len = distance(wall.start, wall.end);
      if (w.width >= len - 0.2) return;
      openings.push({ id: uid('opening'), wallId: wall.id, kind: 'window', type: 'casement', offset: len / 2, width: w.width, height: w.height, sillHeight: 0.9 });
    });
  });
  return {
    ...base,
    floors,
    walls,
    rooms,
    openings,
    roof: layout.roof ? { type: layout.roof.type, pitchDeg: layout.roof.pitchDeg, overhang: 0.5, ridgeAxis: 'x', thickness: 0.25 } : null,
  };
}
