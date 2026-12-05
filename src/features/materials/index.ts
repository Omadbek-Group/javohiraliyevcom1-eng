import { lazy } from 'react';

/** Screens for routes owned by the estimate feature (materials, materialDetail). */
const load = () => import('./screens');
export { materialsI18n } from './i18n';
export const MaterialsList = lazy(() => load().then((m) => ({ default: m.MaterialsList })));
export const MaterialDetail = lazy(() => load().then((m) => ({ default: m.MaterialDetail })));
