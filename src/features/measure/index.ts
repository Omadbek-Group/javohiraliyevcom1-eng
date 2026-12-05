import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { measureI18n } from './i18n';

const load = () => import('./screens');

export const measureFeature: FeatureModule = {
  id: 'native',
  i18n: [measureI18n],
  screens: {
    measure: lazy(() => load().then((m) => ({ default: m.MeasureHub }))),
    measureManual: lazy(() => load().then((m) => ({ default: m.MeasureManual }))),
    measurements: lazy(() => load().then((m) => ({ default: m.Measurements }))),
  },
};
