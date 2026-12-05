import type { FeatureModule } from '../../core/feature';
import { lazy } from 'react';
import { shellI18n } from './i18n';
const screens = () => import('./Screens');
export const shellFeature: FeatureModule = { id:'shell', i18n:[shellI18n], screens:{
  home:lazy(async()=>({default:(await screens()).Home})), search:lazy(async()=>({default:(await screens()).Search})), notifications:lazy(async()=>({default:(await screens()).Notifications})), onboarding:lazy(async()=>({default:(await screens()).Onboarding})), language:lazy(async()=>({default:(await screens()).Language})), role:lazy(async()=>({default:(await screens()).Role})), profile:lazy(async()=>({default:(await screens()).Profile})), settings:lazy(async()=>({default:(await screens()).Settings})), backup:lazy(async()=>({default:(await screens()).Backup})), help:lazy(async()=>({default:(await screens()).Help})), privacy:lazy(async()=>({default:(await screens()).Privacy})), about:lazy(async()=>({default:(await screens()).About})),
} };
export { Splash, type SplashProps } from './Splash';
