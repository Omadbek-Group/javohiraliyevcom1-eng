import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { aiI18n } from './i18n';

const architect = () => import('./architect/screens');

export const aiFeature: FeatureModule = {
  id: 'ai',
  i18n: [aiI18n],
  screens: {
    aiArchitect: lazy(() => architect().then((m) => ({ default: m.ArchitectScreen }))),
    aiArchitectResult: lazy(() => architect().then((m) => ({ default: m.ArchitectResultScreen }))),
    aiRemont: lazy(() => import('./remont/screens').then((m) => ({ default: m.RemontScreen }))),
  },
};
