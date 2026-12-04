import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { libraryI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const libraryFeature: FeatureModule = {
  id: 'library',
  i18n: [libraryI18n],
  screens: {
    library: Placeholder,
  },
};
