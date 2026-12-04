import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { shellI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const shellFeature: FeatureModule = {
  id: 'shell',
  i18n: [shellI18n],
  screens: {
    home: Placeholder,
    search: Placeholder,
    notifications: Placeholder,
    onboarding: Placeholder,
    language: Placeholder,
    role: Placeholder,
    profile: Placeholder,
    settings: Placeholder,
    backup: Placeholder,
    help: Placeholder,
    privacy: Placeholder,
    about: Placeholder,
  },
};

export { Splash, type SplashProps } from './Splash';
