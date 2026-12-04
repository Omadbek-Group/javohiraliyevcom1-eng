import { navigate } from '../../core/router';

/** PUBLIC CONTRACT of the tour feature. Opens the first-person virtual walk for a saved project. */
export function openTour(projectId: string): void {
  navigate('tour', { projectId });
}
