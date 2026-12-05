import type { FeatureModule } from '../../core/feature';
import { projectsI18n } from './i18n';
import Projects, { NewProject, NewDetails, Success, Detail, Progress, Masters } from './Placeholder';

export const projectsFeature: FeatureModule = {
  id: 'projects',
  i18n: [projectsI18n],
  screens: {
    projects: Projects,
    projectNew: NewProject,
    projectNewDetails: NewDetails,
    projectNewSuccess: Success,
    projectDetail: Detail,
    progress: Progress,
    masters: Masters,
    masterDetail: Masters,
    masterRegister: Masters,
    login: Masters,
  },
};
