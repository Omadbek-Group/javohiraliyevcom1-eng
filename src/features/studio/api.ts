import type { ProjectType } from '../../core/db';
import type { HouseModel } from '../../core/model';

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

/** Ready-made projects ("Tayyor loyihalar"). */
export function getTemplates(): readonly HouseTemplate[] {
  return [];
}

/** Creates a NEW editable model (fresh ids) from a template. Throws for unknown ids. */
export function createHouseFromTemplate(id: string): HouseModel {
  throw new Error(`Unknown template: ${id}`);
}
