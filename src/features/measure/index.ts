import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { measureI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const measureFeature: FeatureModule = {
  id: 'native',
  i18n: [measureI18n],
  screens: {
    measure: Placeholder,
    measureManual: Placeholder,
    measurements: Placeholder,
  },
};
