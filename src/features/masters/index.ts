import { lazy } from 'react';
import { mastersI18n } from './i18n';

/** Screens for routes owned by the projects feature (masters, masterDetail, masterRegister, login). */
const load = () => import('./screens');
export { mastersI18n };
export const MastersList = lazy(() => load().then((m) => ({ default: m.MastersList })));
export const MasterDetail = lazy(() => load().then((m) => ({ default: m.MasterDetailScreen })));
export const MasterRegister = lazy(() => load().then((m) => ({ default: m.MasterRegisterScreen })));
export const Login = lazy(() => load().then((m) => ({ default: m.LoginScreen })));
