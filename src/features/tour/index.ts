import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { tourI18n } from './i18n';

const Placeholder = lazy(() => import('./Placeholder'));

export const tourFeature: FeatureModule = {
  id: 'tour',
  i18n: [tourI18n],
  screens: {
    tour: Placeholder,
    savedVideos: Placeholder,
  },
};
