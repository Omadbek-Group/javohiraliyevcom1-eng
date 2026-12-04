import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { scanI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const scanFeature: FeatureModule = {
  id: 'scan',
  i18n: [scanI18n],
  screens: {
    scanHub: Placeholder,
    scanRecord: Placeholder,
    scanUpload: Placeholder,
    scanJob: Placeholder,
    scanResult: Placeholder,
  },
};
