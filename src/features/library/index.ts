import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { libraryI18n } from './i18n';

export const libraryFeature: FeatureModule = {
  id: 'library',
  i18n: [libraryI18n],
  screens: {
    // lazy: the screen pulls three.js
    library: lazy(() => import('./screens/LibraryScreen')),
  },
};
