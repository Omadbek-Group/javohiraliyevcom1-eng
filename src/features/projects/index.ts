import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { projectsI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const projectsFeature: FeatureModule = {
  id: 'projects',
  i18n: [projectsI18n],
  screens: {
    projects: Placeholder,
    projectNew: Placeholder,
    projectNewDetails: Placeholder,
    projectNewSuccess: Placeholder,
    projectDetail: Placeholder,
    progress: Placeholder,
    masters: Placeholder,
    masterDetail: Placeholder,
    masterRegister: Placeholder,
    login: Placeholder,
  },
};
