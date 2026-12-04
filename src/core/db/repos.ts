import { Repository } from './repository';

/** The app's repositories — import these, never open IndexedDB directly. */
export const projectsRepo = new Repository('projects');
export const calculationsRepo = new Repository('calculations');
export const estimatesRepo = new Repository('estimates');
export const materialsRepo = new Repository('materials');
export const measurementsRepo = new Repository('measurements');
export const mediaRepo = new Repository('media');
export const stagesRepo = new Repository('stages');
export const notificationsRepo = new Repository('notifications');
export const profileRepo = new Repository('profile');

export const ALL_REPOS = [
  projectsRepo,
  calculationsRepo,
  estimatesRepo,
  materialsRepo,
  measurementsRepo,
  mediaRepo,
  stagesRepo,
  notificationsRepo,
  profileRepo,
] as const;

/** Deletes a project and everything that belongs to it (stages, media, calculations, measurements, estimates). */
export async function deleteProjectCascade(projectId: string): Promise<void> {
  await Promise.all([
    stagesRepo.deleteWhere('projectId', projectId),
    mediaRepo.deleteWhere('projectId', projectId),
    calculationsRepo.deleteWhere('projectId', projectId),
    measurementsRepo.deleteWhere('projectId', projectId),
    estimatesRepo.deleteWhere('projectId', projectId),
  ]);
  await projectsRepo.delete(projectId);
}
