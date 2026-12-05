import type { ProjectType } from '../../core/db';
import type { HouseModel } from '../../core/model';
import { TEMPLATE_BUILDERS } from './templates';

/**
 * PUBLIC CONTRACT of the studio feature (signatures are final).
 * Imports three.js through build3d — only lazy 3D screens should import this module.
 */
export { buildHouseObject3D, disposeObject3D, mountHouseViewer, renderHouseThumbnail, type BuildOptions, type ViewerOptions } from './build3d';
export { houseFromLayout, houseFromRoomScan } from './convert';

export interface HouseTemplate {
  id: string;
  /** Keys in the "studio" i18n namespace. */
  nameKey: string;
  descriptionKey: string;
  projectType: ProjectType;
  areaM2: number;
  floors: number;
  rooms: number;
}

const TEMPLATES: readonly HouseTemplate[] = [
  { id: 'cottage', nameKey: 'templates.cottage.name', descriptionKey: 'templates.cottage.body', projectType: 'house', areaM2: 80, floors: 1, rooms: 4 },
  { id: 'family', nameKey: 'templates.family.name', descriptionKey: 'templates.family.body', projectType: 'house', areaM2: 240, floors: 2, rooms: 8 },
  { id: 'studio', nameKey: 'templates.studio.name', descriptionKey: 'templates.studio.body', projectType: 'apartment', areaM2: 42, floors: 1, rooms: 2 },
  { id: 'garage', nameKey: 'templates.garage.name', descriptionKey: 'templates.garage.body', projectType: 'outbuilding', areaM2: 24, floors: 1, rooms: 1 },
];

/** Ready-made projects ("Tayyor loyihalar"). */
export function getTemplates(): readonly HouseTemplate[] {
  return TEMPLATES;
}

/** Creates a NEW editable model (fresh ids) from a template. Throws for unknown ids. */
export function createHouseFromTemplate(id: string): HouseModel {
  const build = TEMPLATE_BUILDERS[id];
  if (!build) throw new Error(`Unknown template: ${id}`);
  return build();
}
