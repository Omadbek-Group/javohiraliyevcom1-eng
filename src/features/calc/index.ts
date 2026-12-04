import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { calcI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const calcFeature: FeatureModule = {
  id: 'calc',
  i18n: [calcI18n],
  screens: {
    calcHub: Placeholder,
    calcDetail: Placeholder,
    calcResult: Placeholder,
    savedCalculations: Placeholder,
  },
};
