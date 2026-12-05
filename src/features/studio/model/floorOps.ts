import { uid } from '../../../core/geometry';
import type { Floor, HouseModel } from '../../../core/model';
import { syncRooms } from './rooms';
import { EditError, touch } from './wallOps';

export const DEFAULT_FLOOR_HEIGHT = 3.0;
export const DEFAULT_SLAB = 0.2;

export const sortedFloors = (house: HouseModel): Floor[] => [...house.floors].sort((a, b) => a.level - b.level);

export const topFloor = (house: HouseModel): Floor | undefined => sortedFloors(house).at(-1);

/**
 * Elevations follow the stack: floor above = this elevation + clear height + the upper slab.
 * Level 0 keeps its elevation (normally 0); basements stack downward.
 */
export function recomputeElevations(floors: readonly Floor[]): Floor[] {
  const sorted = [...floors].sort((a, b) => a.level - b.level);
  const groundIdx = Math.max(0, sorted.findIndex((f) => f.level >= 0));
  const out = sorted.map((f) => ({ ...f }));
  const ground = out[groundIdx];
  if (!ground) return out;
  for (let i = groundIdx + 1; i < out.length; i += 1) {
    const below = out[i - 1] as Floor;
    const cur = out[i] as Floor;
    out[i] = { ...cur, elevation: round(below.elevation + below.height + cur.slabThickness) };
  }
  for (let i = groundIdx - 1; i >= 0; i -= 1) {
    const above = out[i + 1] as Floor;
    const cur = out[i] as Floor;
    out[i] = { ...cur, elevation: round(above.elevation - above.slabThickness - cur.height) };
  }
  return out;
}

const round = (v: number): number => Math.round(v * 1000) / 1000;

export function addFloor(house: HouseModel): { house: HouseModel; floorId: string } {
  const top = topFloor(house);
  const floor: Floor = {
    id: uid('floor'),
    name: '',
    level: top ? top.level + 1 : 0,
    elevation: 0,
    height: top?.height ?? DEFAULT_FLOOR_HEIGHT,
    slabThickness: top?.slabThickness ?? DEFAULT_SLAB,
  };
  return { house: touch({ ...house, floors: recomputeElevations([...house.floors, floor]) }), floorId: floor.id };
}

/** New floor on top with a copy of the walls, openings, rooms and furniture of `sourceId` (fresh ids). */
export function copyFloor(house: HouseModel, sourceId: string): { house: HouseModel; floorId: string } {
  const source = house.floors.find((f) => f.id === sourceId);
  if (!source) throw new EditError('notFound');
  const added = addFloor(house);
  const floorId = added.floorId;
  const wallIds = new Map<string, string>();
  const walls = house.walls
    .filter((w) => w.floorId === sourceId)
    .map((w) => {
      const id = uid('wall');
      wallIds.set(w.id, id);
      return { ...w, id, floorId, start: { ...w.start }, end: { ...w.end }, materials: { ...w.materials } };
    });
  const openings = house.openings
    .filter((o) => wallIds.has(o.wallId))
    .map((o) => ({ ...o, id: uid('opening'), wallId: wallIds.get(o.wallId) as string }));
  const rooms = house.rooms
    .filter((r) => r.floorId === sourceId)
    .map((r) => ({ ...r, id: uid('room'), floorId, polygon: r.polygon.map((p) => ({ ...p })) }));
  const furniture = house.furniture
    .filter((f) => f.floorId === sourceId)
    .map((f) => ({ ...f, id: uid('furniture'), floorId, position: { ...f.position }, scale: { ...f.scale } }));
  const floors = added.house.floors.map((f) => (f.id === floorId ? { ...f, height: source.height, slabThickness: source.slabThickness } : f));
  const next: HouseModel = {
    ...added.house,
    floors: recomputeElevations(floors),
    walls: [...house.walls, ...walls],
    openings: [...house.openings, ...openings],
    rooms: [...house.rooms, ...rooms],
    furniture: [...house.furniture, ...furniture],
  };
  return { house: touch(syncRooms(next)), floorId };
}

/** Removes a floor with everything on it; floors above shift down. The last floor cannot be removed. */
export function removeFloor(house: HouseModel, floorId: string): HouseModel {
  if (house.floors.length <= 1) throw new EditError('lastFloor');
  const floor = house.floors.find((f) => f.id === floorId);
  if (!floor) throw new EditError('notFound');
  const wallIds = new Set(house.walls.filter((w) => w.floorId === floorId).map((w) => w.id));
  const floors = house.floors
    .filter((f) => f.id !== floorId)
    .map((f) => (f.level > floor.level ? { ...f, level: f.level - 1 } : f));
  return touch({
    ...house,
    floors: recomputeElevations(floors),
    walls: house.walls.filter((w) => w.floorId !== floorId),
    openings: house.openings.filter((o) => !wallIds.has(o.wallId)),
    rooms: house.rooms.filter((r) => r.floorId !== floorId),
    stairs: house.stairs.filter((s) => s.floorId !== floorId),
    balconies: house.balconies.filter((b) => b.floorId !== floorId),
    furniture: house.furniture.filter((f) => f.floorId !== floorId),
    meta: { ...house.meta, unknownRegions: house.meta.unknownRegions.filter((u) => u.floorId !== floorId) },
  });
}

export function updateFloor(house: HouseModel, floorId: string, patch: Partial<Pick<Floor, 'height' | 'slabThickness' | 'name'>>): HouseModel {
  if (patch.height !== undefined && !(patch.height >= 2 && patch.height <= 8)) throw new EditError('invalidValue');
  if (patch.slabThickness !== undefined && !(patch.slabThickness >= 0.05 && patch.slabThickness <= 1)) throw new EditError('invalidValue');
  if (!house.floors.some((f) => f.id === floorId)) throw new EditError('notFound');
  const floors = recomputeElevations(house.floors.map((f) => (f.id === floorId ? { ...f, ...patch } : f)));
  // openings must still fit under a lowered ceiling
  const floorOfWall = new Map(house.walls.map((w) => [w.id, w]));
  const openings = house.openings.filter((o) => {
    const w = floorOfWall.get(o.wallId);
    if (!w || w.floorId !== floorId || w.height !== null) return true;
    const f = floors.find((x) => x.id === floorId) as Floor;
    return o.sillHeight + o.height <= f.height + 1e-9;
  });
  return touch({ ...house, floors, openings });
}
