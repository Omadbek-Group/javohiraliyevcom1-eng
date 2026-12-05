import type { FeatureModule } from '../../core/feature';
import { estimateI18n } from './i18n';
import { EstimateDetailScreen, EstimatesScreen } from './screens';
import { MaterialDetail, MaterialsList } from '../materials';

export const estimateFeature: FeatureModule = {
  id: 'estimate',
  i18n: [estimateI18n],
  screens: {
    estimates: EstimatesScreen,
    estimateDetail: EstimateDetailScreen,
    materials: MaterialsList,
    materialDetail: MaterialDetail,
  },
};
