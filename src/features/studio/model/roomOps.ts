import { boundingBox, pointInPolygon, pointOnWall, polygonCentroid, projectOnSegment, wallNormal } from '../../../core/geometry';
import type { HouseModel, Opening, Room, RoomScanResult, Vec2, Wall } from '../../../core/model';
import { houseFromRoomScan } from '../convert';
import { sortedFloors } from './floorOps';
import { touch } from './wallOps';

const ON_EDGE_M = 0.05;
const BESIDE_GAP_M = 0.5;
const DOOR_PROBE_M = 0.5;

type Transform = (p: Vec2) => Vec2;

const onBoundary = (p: Vec2, poly: readonly Vec2[]): boolean =>
  poly.some((a, i) => projectOnSegment(p, a, poly[(i + 1) % poly.length] as Vec2).distance < ON_EDGE_M);

/**
 * Walls that outline the room (both ends and the middle on its polygon).
 * shortcut: a wall shared by two rooms belongs to both, so moving one room drags it along; scanned rooms have
 * their own walls back to back, upgrade when drawn rooms need independent moves.
 */
export function roomWallIds(house: HouseModel, room: Room): Set<string> {
  const mid = (w: Wall): Vec2 => ({ x: (w.start.x + w.end.x) / 2, y: (w.start.y + w.end.y) / 2 });
  return new Set(
    house.walls
      .filter((w) => w.floorId === room.floorId && [w.start, w.end, mid(w)].every((p) => onBoundary(p, room.polygon)))
      .map((w) => w.id),
  );
}

function transformRoom(house: HouseModel, roomId: string, f: Transform): HouseModel {
  const room = house.rooms.find((r) => r.id === roomId);
  if (!room) return house;
  const ids = roomWallIds(house, room);
  return touch({
    ...house,
    rooms: house.rooms.map((r) => (r.id === roomId ? { ...r, polygon: r.polygon.map(f) } : r)),
    walls: house.walls.map((w) => (ids.has(w.id) ? { ...w, start: f(w.start), end: f(w.end) } : w)),
  });
}

const rotation = (angle: number, center: Vec2, to: Vec2 = center): Transform => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return (p) => ({ x: to.x + (p.x - center.x) * c - (p.y - center.y) * s, y: to.y + (p.x - center.x) * s + (p.y - center.y) * c });
};

/** Moves a room together with its walls (and their doors/windows, which are wall-relative). */
export const moveRoom = (house: HouseModel, roomId: string, d: Vec2): HouseModel =>
  transformRoom(house, roomId, (p) => ({ x: p.x + d.x, y: p.y + d.y }));

/** Rotates a room with its walls about its centroid. */
export function rotateRoom(house: HouseModel, roomId: string, angle: number): HouseModel {
  const room = house.rooms.find((r) => r.id === roomId);
  return room ? transformRoom(house, roomId, rotation(angle, polygonCentroid(room.polygon))) : house;
}

interface DoorFrame {
  center: Vec2;
  /** Unit normal pointing into the room the door belongs to. */
  inward: Vec2;
  thickness: number;
}

function doorFrame(o: Opening, wall: Wall, room: Room): DoorFrame {
  const center = pointOnWall(wall, o.offset);
  const n = wallNormal(wall);
  const c = polygonCentroid(room.polygon);
  const into = (c.x - center.x) * n.x + (c.y - center.y) * n.y >= 0;
  return { center, inward: into ? n : { x: -n.x, y: -n.y }, thickness: wall.thickness };
}

/** Doors of `rooms` that open onto no other room yet (best candidates to connect a new room to). */
function freeDoors(house: HouseModel, rooms: readonly Room[]): DoorFrame[] {
  const frames: DoorFrame[] = [];
  for (const room of rooms) {
    const ids = roomWallIds(house, room);
    for (const o of house.openings.filter((x) => x.kind === 'door' && ids.has(x.wallId))) {
      const wall = house.walls.find((w) => w.id === o.wallId) as Wall;
      const f = doorFrame(o, wall, room);
      const probe = { x: f.center.x - f.inward.x * DOOR_PROBE_M, y: f.center.y - f.inward.y * DOOR_PROBE_M };
      if (!house.rooms.some((r) => r.floorId === room.floorId && pointInPolygon(probe, r.polygon))) frames.push(f);
    }
  }
  return frames;
}

const angleOf = (v: Vec2): number => Math.atan2(v.y, v.x);

/** Transform that puts `door` of the new room against `target`, wall to wall, the new room on the far side. */
function doorToDoor(door: DoorFrame, target: DoorFrame): Transform {
  const angle = angleOf({ x: -target.inward.x, y: -target.inward.y }) - angleOf(door.inward);
  const gap = (door.thickness + target.thickness) / 2;
  const to = { x: target.center.x - target.inward.x * gap, y: target.center.y - target.inward.y * gap };
  return rotation(angle, door.center, to);
}

export interface AddedRoom {
  house: HouseModel;
  /** 'door': joined through a matching doorway; 'beside': no free door pair, placed next to the plan. */
  placement: 'door' | 'beside';
}

/**
 * Adds a scanned room to the lowest floor of an existing project. Placement: if the new room and the plan both have a
 * door that leads nowhere yet, the two doorways are joined; otherwise the room is put beside the plan and the user
 * drags / rotates it in Studio.
 */
export function addRoomScan(house: HouseModel, scan: RoomScanResult): AddedRoom {
  const floor = sortedFloors(house)[0];
  if (!floor) throw new Error('house has no floors');
  const part = houseFromRoomScan(scan);
  const room = { ...(part.rooms[0] as Room), floorId: floor.id };
  const walls = part.walls.map((w) => ({ ...w, floorId: floor.id }));
  const onFloor = house.rooms.filter((r) => r.floorId === floor.id);
  const target = freeDoors(house, onFloor)[0];
  const ownDoor = part.openings.find((o) => o.kind === 'door');
  let f: Transform;
  let placement: AddedRoom['placement'];
  if (target && ownDoor) {
    f = doorToDoor(doorFrame(ownDoor, walls.find((w) => w.id === ownDoor.wallId) as Wall, room), target);
    placement = 'door';
  } else {
    const plan = boundingBox(house.walls.filter((w) => w.floorId === floor.id).flatMap((w) => [w.start, w.end]));
    const own = boundingBox(room.polygon) as NonNullable<ReturnType<typeof boundingBox>>;
    const d = plan ? { x: plan.maxX + BESIDE_GAP_M - own.minX, y: plan.minY - own.minY } : { x: 0, y: 0 };
    f = (p) => ({ x: p.x + d.x, y: p.y + d.y });
    placement = 'beside';
  }
  return {
    placement,
    house: touch({
      ...house,
      rooms: [...house.rooms, { ...room, polygon: room.polygon.map(f) }],
      walls: [...house.walls, ...walls.map((w) => ({ ...w, start: f(w.start), end: f(w.end) }))],
      openings: [...house.openings, ...part.openings],
      meta: {
        ...house.meta,
        unknownRegions: [
          ...house.meta.unknownRegions,
          ...part.meta.unknownRegions.map((u) => ({ ...u, floorId: floor.id, polygon: u.polygon.map(f) })),
        ],
      },
    }),
  };
}
