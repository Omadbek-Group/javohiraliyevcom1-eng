import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { tourI18n } from './i18n';

export const tourFeature: FeatureModule = {
  id: 'tour',
  i18n: [tourI18n],
  screens: {
    tour: lazy(() => import('./screens/TourScreen')),
    savedVideos: lazy(() => import('./screens/SavedVideosScreen')),
  },
};
