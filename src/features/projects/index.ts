import type { FeatureModule } from '../../core/feature';
import { projectsI18n } from './i18n';
import Projects, { NewProject, NewDetails, Success, Detail, Progress } from './ProjectScreens';
import { Login, MasterDetail, MasterRegister, MastersList } from '../masters';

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
    masters: MastersList,
    masterDetail: MasterDetail,
    masterRegister: MasterRegister,
    login: Login,
  },
};
