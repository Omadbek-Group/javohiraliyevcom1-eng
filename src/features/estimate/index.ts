import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { estimateI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const estimateFeature: FeatureModule = {
  id: 'estimate',
  i18n: [estimateI18n],
  screens: {
    estimates: Placeholder,
    estimateDetail: Placeholder,
    materials: Placeholder,
    materialDetail: Placeholder,
  },
};
