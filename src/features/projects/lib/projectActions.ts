import {
  calculationsRepo,
  deleteProjectCascade,
  estimatesRepo,
  measurementsRepo,
  mediaRepo,
  notificationsRepo,
  projectsRepo,
  stagesRepo,
  type Project,
  type ProjectType,
} from '../../../core/db';
import { createEmptyHouse, createFloor, uid } from '../../../core/geometry';
import type { HouseModel } from '../../../core/model';
import { defaultStages } from './stages';
import type { ValidDetails } from './wizard';

const DEFAULT_FLOOR_HEIGHT = 2.8;
const DEFAULT_SLAB = 0.2;

/** Empty site with the requested number of floors stacked at standard height. */
export function emptyHouse(name: string, floorsCount: number): HouseModel {
  const base = createEmptyHouse(name, 'manual');
  const count = Math.max(1, Math.floor(floorsCount));
  const floors = Array.from({ length: count }, (_, level) => createFloor(level, level * (DEFAULT_FLOOR_HEIGHT + DEFAULT_SLAB)));
  return { ...base, floors };
}

/** Saves a new project with its model and the 10 default construction stages. */
export async function createProject(type: ProjectType, details: ValidDetails, house: HouseModel): Promise<Project> {
  const project = await projectsRepo.create({
    name: details.name,
    type,
    status: 'planning',
    archived: false,
    totalArea: details.totalArea,
    floorsCount: details.floorsCount,
    address: details.address,
    budget: null,
    thumbnail: null,
    house: { ...house, name: details.name },
  });
  await Promise.all(defaultStages(project.id).map((s) => stagesRepo.create(s)));
  return project;
}

/**
 * Copies the project and its model (with a new model id) — not media, estimates or stages, which belong
 * to the real construction of the original. The copy gets fresh default stages.
 */
export async function duplicateProject(source: Project, copyName: string): Promise<Project> {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = source;
  const now = Date.now();
  const house = source.house ? { ...source.house, id: uid('house'), name: copyName, meta: { ...source.house.meta, createdAt: now, updatedAt: now } } : null;
  const copy = await projectsRepo.create({ ...rest, name: copyName, archived: false, house });
  await Promise.all(defaultStages(copy.id).map((s) => stagesRepo.create(s)));
  return copy;
}

/** Saves edited wizard details (+ planned budget). The model keeps the project name. */
export async function updateProjectDetails(id: string, details: ValidDetails, budget: number | null): Promise<Project> {
  if (budget !== null && (!Number.isFinite(budget) || budget < 0)) throw new Error('invalidBudget');
  return projectsRepo.update(id, (cur) => ({
    name: details.name,
    totalArea: details.totalArea,
    floorsCount: details.floorsCount,
    address: details.address,
    budget,
    house: cur.house ? { ...cur.house, name: details.name } : cur.house,
  }));
}

export const setArchived = (id: string, archived: boolean): Promise<Project> => projectsRepo.update(id, { archived });

export interface LinkedCounts {
  stages: number;
  media: number;
  calculations: number;
  measurements: number;
  estimates: number;
}

/** What a cascade delete would remove — shown in the confirmation dialog before anything is deleted. */
export async function countLinked(projectId: string): Promise<LinkedCounts> {
  const where = { index: 'projectId', value: projectId };
  const [stages, media, calculations, measurements, estimates] = await Promise.all([
    stagesRepo.findAll({ where }),
    mediaRepo.findAll({ where }),
    calculationsRepo.findAll({ where }),
    measurementsRepo.findAll({ where }),
    estimatesRepo.findAll({ where }),
  ]);
  return {
    stages: stages.length,
    media: media.length,
    calculations: calculations.length,
    measurements: measurements.length,
    estimates: estimates.length,
  };
}

/** Deletes the project with all linked records and the notifications that point at it. */
export async function deleteProject(projectId: string): Promise<void> {
  await deleteProjectCascade(projectId);
  const stale = await notificationsRepo.findAll({
    filter: (n) => !!n.link?.params && Object.values(n.link.params).includes(projectId),
  });
  await Promise.all(stale.map((n) => notificationsRepo.delete(n.id)));
}

/** True when the model has something to render (walls, rooms or site features). */
export const hasGeometry = (house: HouseModel | null | undefined): house is HouseModel =>
  !!house && (house.walls.length > 0 || house.rooms.length > 0 || house.site.features.length > 0);
