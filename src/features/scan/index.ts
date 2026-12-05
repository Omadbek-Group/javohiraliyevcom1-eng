import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { scanI18n } from './i18n';

const load = () => import('./screens');

export const scanFeature: FeatureModule = {
  id: 'scan',
  i18n: [scanI18n],
  screens: {
    scanHub: lazy(() => load().then((m) => ({ default: m.ScanHub }))),
    scanRecord: lazy(() => load().then((m) => ({ default: m.ScanStart }))),
    scanUpload: lazy(() => load().then((m) => ({ default: m.ScanStart }))),
    scanJob: lazy(() => load().then((m) => ({ default: m.ScanJobScreen }))),
    scanResult: lazy(() => load().then((m) => ({ default: m.ScanResultScreen }))),
    scanQuick: lazy(() => import('./QuickScan').then((m) => ({ default: m.QuickScanScreen }))),
  },
};
