import type { TFunction } from '../../core/i18n';
import type { Floor, HouseModel, Room } from '../../core/model';
import type { tourI18n } from './i18n';

type TourT = TFunction<(typeof tourI18n)['dicts']['uz']>;

/** Floor name, or "1-qavat" / "Yertoʻla" for unnamed floors (level 0 = first floor). */
export function floorLabel(t: TourT, floor: Pick<Floor, 'name' | 'level'>): string {
  if (floor.name.trim()) return floor.name;
  return floor.level < 0 ? t('rooms.basement') : t('rooms.floorN', { n: floor.level + 1 });
}

/** Room name, or "N-xona" (numbered within its floor) when the user left the name empty. */
export function roomLabel(t: TourT, house: Pick<HouseModel, 'rooms'>, room: Pick<Room, 'id' | 'name' | 'floorId'>): string {
  if (room.name.trim()) return room.name;
  const n = house.rooms.filter((r) => r.floorId === room.floorId).findIndex((r) => r.id === room.id) + 1;
  return t('rooms.roomN', { n: Math.max(1, n) });
}
