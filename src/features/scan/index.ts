import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { scanI18n } from './i18n';

const load = () => import('./screens');
const video = () => import('./video');

export const scanFeature: FeatureModule = {
  id: 'scan',
  i18n: [scanI18n],
  screens: {
    scanHub: lazy(() => load().then((m) => ({ default: m.ScanHub }))),
    scanDims: lazy(() => import('./dims').then((m) => ({ default: m.ScanDimsScreen }))),
    scanVideo: lazy(() => video().then((m) => ({ default: m.VideoScanHub }))),
    scanRecord: lazy(() => video().then((m) => ({ default: m.ScanStart }))),
    scanUpload: lazy(() => video().then((m) => ({ default: m.ScanStart }))),
    scanJob: lazy(() => video().then((m) => ({ default: m.ScanJobScreen }))),
    scanResult: lazy(() => video().then((m) => ({ default: m.ScanResultScreen }))),
  },
};
