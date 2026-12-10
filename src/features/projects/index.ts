import type { FeatureModule } from '../../core/feature';
import { Login, MasterDetail, MasterRegister, MastersList } from '../masters';
import { projectsI18n } from './i18n';
import './projects.css';
import { CreatedScreen, NewDetailsScreen, NewProjectScreen } from './screens/CreateScreens';
import { ProjectDetailScreen } from './screens/ProjectDetailScreen';
import { ProjectListScreen } from './screens/ProjectListScreen';
import { ProgressScreen } from './screens/ProgressScreen';

export const projectsFeature: FeatureModule = {
  id: 'projects',
  i18n: [projectsI18n],
  screens: {
    projects: ProjectListScreen,
    projectNew: NewProjectScreen,
    projectNewDetails: NewDetailsScreen,
    projectNewSuccess: CreatedScreen,
    projectDetail: ProjectDetailScreen,
    progress: ProgressScreen,
    masters: MastersList,
    masterDetail: MasterDetail,
    masterRegister: MasterRegister,
    login: Login,
  },
};
