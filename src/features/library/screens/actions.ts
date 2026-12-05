import { projectsRepo, type Project } from '../../../core/db';
import type { HouseModel } from '../../../core/model';
import { addFurnitureToHouse, applyMaterialTarget, countOverrides, NoFloorError, type MaterialTarget } from '../placement';
import type { FurnitureCatalogItem } from '../types';

export class MissingHouseError extends Error {
  constructor() {
    super('Project has no 3D model');
    this.name = 'MissingHouseError';
  }
}

/** Loads a project that can receive library items (has a HouseModel); throws MissingHouseError otherwise. */
export async function loadModelProject(projectId: string): Promise<Project & { house: HouseModel }> {
  const p = await projectsRepo.findById(projectId);
  if (!p?.house) throw new MissingHouseError();
  return p as Project & { house: HouseModel };
}

async function updateHouse(projectId: string, change: (house: HouseModel) => HouseModel, needsFloor: boolean): Promise<Project> {
  const p = await loadModelProject(projectId);
  if (needsFloor && !p.house.floors.length) throw new NoFloorError();
  // the change is re-applied to the stored record inside the write transaction (no lost updates)
  return projectsRepo.update(projectId, (cur) => (cur.house ? { house: change(cur.house) } : {}));
}

export const addFurnitureToProject = (projectId: string, item: FurnitureCatalogItem, floorId?: string | null): Promise<Project> =>
  updateHouse(projectId, (house) => addFurnitureToHouse(house, item, { floorId }).house, true);

export const applyMaterialToProject = (projectId: string, materialId: string, target: MaterialTarget): Promise<Project> =>
  updateHouse(projectId, (house) => applyMaterialTarget(house, materialId, target), false);

/** Per-room / per-wall / roof finishes that applying a whole-house slot would replace (0 for site targets). */
export async function overridesReplacedBy(projectId: string, target: MaterialTarget): Promise<number> {
  if (target.kind !== 'house') return 0;
  const p = await loadModelProject(projectId);
  return countOverrides(p.house, target.slot);
}
