import { getNamespace, translate, type Namespace } from '../../../core/i18n';
import { projectsRepo, type Project, type ProjectType } from '../../../core/db';
import type { HouseModel } from '../../../core/model';
import { hasGeometry } from './projectActions';

/**
 * Lazy bridge to the studio public API (it pulls three.js) — loaded only when a screen needs
 * templates, thumbnails or the live viewer, so the projects list stays light on weak phones.
 */
export const loadStudio = () => import('../../studio/api');

export const THUMBNAIL_SIZE = 360;

export interface TemplateOption {
  id: string;
  name: string;
  description: string;
  areaM2: number;
  floors: number;
  rooms: number;
}

function studioText(key: string): string {
  const ns = getNamespace('studio');
  return ns ? translate(ns as Namespace, key as never) : key;
}

/** Studio templates that fit a project type. */
export async function templatesFor(type: ProjectType): Promise<TemplateOption[]> {
  const studio = await loadStudio();
  return studio
    .getTemplates()
    .filter((t) => t.projectType === type)
    .map((t) => ({ id: t.id, name: studioText(t.nameKey), description: studioText(t.descriptionKey), areaM2: t.areaM2, floors: t.floors, rooms: t.rooms }));
}

export async function houseFromTemplate(id: string): Promise<HouseModel> {
  const studio = await loadStudio();
  return studio.createHouseFromTemplate(id);
}

const templateThumbs = new Map<string, Promise<string>>();

/** Rendered preview of a template (cached for the app session). */
export function templateThumbnail(id: string): Promise<string> {
  const cached = templateThumbs.get(id);
  if (cached) return cached;
  const job = loadStudio().then((s) => s.renderHouseThumbnail(s.createHouseFromTemplate(id), THUMBNAIL_SIZE));
  job.catch(() => templateThumbs.delete(id));
  templateThumbs.set(id, job);
  return job;
}

/**
 * Renders and stores the project thumbnail from its model (nothing is stored for an empty model).
 * Failures (no WebGL) are swallowed: the card falls back to the type icon.
 */
export async function refreshThumbnail(project: Project): Promise<string | null> {
  if (!hasGeometry(project.house)) return null;
  try {
    const studio = await loadStudio();
    const thumbnail = await studio.renderHouseThumbnail(project.house, THUMBNAIL_SIZE);
    await projectsRepo.update(project.id, { thumbnail });
    return thumbnail;
  } catch {
    return null;
  }
}
