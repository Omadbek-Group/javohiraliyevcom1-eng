import { uid } from '../../../core/geometry';
import type { Balcony, HouseModel, SiteFeature } from '../../../core/model';
import { houseFromLayout } from '../../studio/api';
import type { Concept } from '../types';
import { addLayoutDoors } from './doors';
import { conceptOutdoorRooms, conceptToLayout, roomPolygon } from './layout';

/** Concept → editable HouseModel (studio.houseFromLayout + doors, balconies, terraces, roof ridge). Lazy screens only. */

const RAILING_HEIGHT = 1.0;

function withOutdoor(house: HouseModel, concept: Concept): HouseModel {
  const balconies: Balcony[] = [];
  const features: SiteFeature[] = [];
  for (const { level, room } of conceptOutdoorRooms(concept)) {
    const floor = house.floors.find((f) => f.level === level);
    if (!floor) continue;
    if (level === 0) {
      features.push({ id: uid('site'), kind: 'terrace', polygon: roomPolygon(room), name: room.name.trim() });
    } else {
      balconies.push({ id: uid('balcony'), floorId: floor.id, polygon: roomPolygon(room), railingHeight: RAILING_HEIGHT });
    }
  }
  return {
    ...house,
    balconies: [...house.balconies, ...balconies],
    site: { ...house.site, features: [...house.site.features, ...features] },
  };
}

function withRoofAxis(house: HouseModel, concept: Concept): HouseModel {
  const top = [...concept.floors].sort((a, b) => b.level - a.level)[0];
  if (!house.roof || !top) return house;
  // ridge runs along the longer side of the top floor (usual practice; editable in Studio)
  return { ...house, roof: { ...house.roof, ridgeAxis: top.footprint_width >= top.footprint_depth ? 'x' : 'y' } };
}

export function buildConceptHouse(concept: Concept, floorName: (level: number) => string): HouseModel {
  const layout = conceptToLayout(concept);
  const base = houseFromLayout(layout);
  const named: HouseModel = { ...base, floors: base.floors.map((f) => ({ ...f, name: f.name || floorName(f.level) })) };
  return withRoofAxis(withOutdoor(addLayoutDoors(named, layout), concept), concept);
}
