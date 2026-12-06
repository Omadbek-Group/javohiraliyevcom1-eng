import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { scanI18n } from './i18n';

const load = () => import('./screens');

export const scanFeature: FeatureModule = {
  id: 'scan',
  i18n: [scanI18n],
  screens: {
    scanHub: lazy(() => load().then((m) => ({ default: m.ScanHub }))),
  },
};
