import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { studioI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const studioFeature: FeatureModule = {
  id: 'studio',
  i18n: [studioI18n],
  screens: {
    studioHub: Placeholder,
    studioEditor: Placeholder,
    studioTemplates: Placeholder,
  },
};
