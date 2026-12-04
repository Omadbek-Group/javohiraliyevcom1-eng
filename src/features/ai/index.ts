import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { aiI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const aiFeature: FeatureModule = {
  id: 'ai',
  i18n: [aiI18n],
  screens: {
    aiArchitect: Placeholder,
    aiArchitectResult: Placeholder,
    aiRemont: Placeholder,
  },
};
