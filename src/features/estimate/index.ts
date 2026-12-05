import type { FeatureModule } from '../../core/feature';
import { estimateI18n } from './i18n';
import Placeholder, { MaterialsScreen } from './Placeholder';

export const estimateFeature: FeatureModule = {
  id: 'estimate',
  i18n: [estimateI18n],
  screens: {
    estimates: Placeholder,
    estimateDetail: Placeholder,
    materials: MaterialsScreen,
    materialDetail: MaterialsScreen,
  },
};
