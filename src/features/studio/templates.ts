import { createEmptyHouse } from '../../core/geometry';
import { translate } from '../../core/i18n';
import type { HouseModel, RoomKind, Vec2 } from '../../core/model';
import { copyFloor } from './model/floorOps';
import { labelRooms, syncRooms } from './model/rooms';
import { OPENING_PRESETS } from './model/types';
import { addOpening, addRectRoom, addWall, nearestWall } from './model/wallOps';
import { setRoof } from './model/elementOps';
import { studioI18n } from './i18n';

type Seg = [number, number, number, number];
interface Plan {
  size: [number, number];
  inner: readonly Seg[];
  /** [x, y, presetId]: the opening is put on the wall nearest to the point. */
  openings: readonly [number, number, string][];
  rooms: readonly [number, number, RoomKind][];
}

function buildFloor(house: HouseModel, floorId: string, plan: Plan): HouseModel {
  let h = addRectRoom(house, floorId, { x: 0, y: 0 }, { x: plan.size[0], y: plan.size[1] }, 'exterior');
  for (const [x1, y1, x2, y2] of plan.inner) h = addWall(h, floorId, { x: x1, y: y1 }, { x: x2, y: y2 }, 'interior').house;
  for (const [x, y, presetId] of plan.openings) {
    const hit = nearestWall(h, floorId, { x, y }, 0.5);
    const preset = OPENING_PRESETS.find((p) => p.id === presetId);
    if (hit && preset) h = addOpening(h, hit.wall.id, preset, hit.offset).house;
  }
  h = syncRooms(h);
  return labelRooms(h, plan.rooms.map(([x, y, kind]) => ({ floorId, at: { x, y } as Vec2, kind })));
}

function make(id: string, plans: readonly Plan[], roof: boolean): HouseModel {
  let house = createEmptyHouse(translate(studioI18n, `templates.${id}.name`), 'template');
  const first = house.floors[0]!.id;
  house = buildFloor(house, first, plans[0]!);
  for (const plan of plans.slice(1)) {
    const res = copyFloor(house, first);
    const floorId = res.floorId;
    // Upper floor keeps the outline; its own partitions replace the copied ones.
    const cleared = { ...res.house, walls: res.house.walls.filter((w) => w.floorId !== floorId), openings: res.house.openings.filter((o) => res.house.walls.some((w) => w.id === o.wallId && w.floorId !== floorId)), rooms: res.house.rooms.filter((r) => r.floorId !== floorId), furniture: res.house.furniture.filter((f) => f.floorId !== floorId) };
    house = buildFloor(cleared, floorId, plan);
  }
  return roof ? setRoof(house, { type: 'gable', pitchDeg: 30, overhang: 0.5, ridgeAxis: 'x', thickness: 0.2 }) : house;
}

const COTTAGE: Plan = {
  size: [10, 8],
  inner: [[6, 0, 6, 8], [6, 4, 10, 4], [0, 5, 6, 5]],
  openings: [[3, 0, 'door-entrance'], [6, 2, 'door-interior'], [6, 6, 'door-interior'], [3, 5, 'door-wide'],
    [8, 0, 'window-standard'], [8, 8, 'window-standard'], [3, 8, 'window-standard'], [0, 2.5, 'window-wide'], [10, 6, 'window-standard']],
  rooms: [[3, 2.5, 'living'], [8, 2, 'bedroom'], [8, 6, 'bedroom'], [3, 6.5, 'kitchen']],
};

const FAMILY_GROUND: Plan = {
  size: [12, 10],
  inner: [[7, 0, 7, 10], [7, 6, 12, 6], [0, 6, 7, 6]],
  openings: [[3.5, 0, 'door-entrance'], [7, 3, 'door-wide'], [7, 8, 'door-interior'], [3.5, 6, 'door-wide'],
    [1.5, 0, 'window-wide'], [10, 0, 'window-standard'], [3.5, 10, 'window-standard'], [10, 10, 'window-standard'], [12, 8, 'window-small']],
  rooms: [[3.5, 3, 'living'], [9.5, 3, 'office'], [9.5, 8, 'bathroom'], [3.5, 8, 'kitchen']],
};
const FAMILY_UPPER: Plan = {
  size: [12, 10],
  inner: [[6, 0, 6, 10], [0, 5, 12, 5]],
  openings: [[3, 5, 'door-interior'], [9, 5, 'door-interior'], [6, 7.5, 'door-interior'],
    [3, 0, 'window-standard'], [9, 0, 'window-standard'], [3, 10, 'window-standard'], [9, 10, 'window-small']],
  rooms: [[3, 2.5, 'bedroom'], [9, 2.5, 'kids'], [3, 7.5, 'hall'], [9, 7.5, 'bathroom']],
};

const STUDIO: Plan = {
  size: [7, 6],
  inner: [[5, 0, 5, 3], [5, 3, 7, 3]],
  openings: [[2, 0, 'door-entrance'], [6, 3, 'door-interior'], [2, 6, 'window-panoramic'], [0, 3, 'window-standard']],
  rooms: [[2.5, 3.5, 'living'], [6, 1.5, 'bathroom']],
};

const GARAGE: Plan = {
  size: [6, 4],
  inner: [],
  openings: [[3, 0, 'door-garage'], [6, 2, 'window-small']],
  rooms: [[3, 2, 'garage']],
};

export const TEMPLATE_BUILDERS: Readonly<Record<string, () => HouseModel>> = {
  cottage: () => make('cottage', [COTTAGE], true),
  family: () => make('family', [FAMILY_GROUND, FAMILY_UPPER], true),
  studio: () => make('studio', [STUDIO], false),
  garage: () => make('garage', [GARAGE], true),
};
