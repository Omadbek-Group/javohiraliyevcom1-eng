import type * as THREE from 'three';
import type { GraphicsQuality } from '../../../core/settings';
import type { FurnitureCatalogItem, FurnitureCategory } from '../types';
import { APPLIANCES } from './appliances';
import { BATH } from './bath';
import { BEDROOM } from './bedroom';
import type { FurnitureDef } from './def';
import { DECOR } from './decor';
import { KITCHEN } from './kitchen';
import { Kit } from './kit';
import { NATURE } from './nature';
import { OUTDOOR } from './outdoor';
import { SEATING } from './seating';
import { TABLES } from './tables';

/** Category order shown in the library browser. */
export const FURNITURE_CATEGORIES: readonly FurnitureCategory[] = [
  'sofa', 'armchair', 'table', 'chair', 'bed', 'wardrobe', 'kitchen', 'tv', 'fridge', 'ac',
  'lamp', 'curtain', 'rug', 'plant', 'bath', 'tree', 'outdoor',
];

/**
 * Every furniture model. Data-driven: add an `item(...)` to one of the category files (or a new file
 * listed here) + its name in i18n. Ids are stored in user projects — never rename or remove one.
 */
export const FURNITURE_DEFS: readonly FurnitureDef[] = [...SEATING, ...TABLES, ...BEDROOM, ...KITCHEN, ...APPLIANCES, ...DECOR, ...BATH, ...NATURE, ...OUTDOOR];

const BY_ID = new Map(FURNITURE_DEFS.map((d) => [d.id, d]));

export const findFurnitureDef = (id: string): FurnitureDef | undefined => BY_ID.get(id);

export const FURNITURE_CATALOG: readonly FurnitureCatalogItem[] = FURNITURE_DEFS.map(({ build: _build, ...rest }) => rest);

export class UnknownFurnitureError extends Error {
  constructor(readonly furnitureId: string) {
    super(`Unknown furniture: ${furnitureId}`);
    this.name = 'UnknownFurnitureError';
  }
}

export function buildFurniture(def: FurnitureDef, quality: GraphicsQuality): THREE.Group {
  const kit = new Kit(quality);
  def.build(kit);
  const group = kit.build(`furniture:${def.id}`);
  group.userData = { catalogId: def.id, quality, size: { ...def.size } };
  return group;
}
