import type { FeatureModule } from '../core/feature';
import type { ScreenMap } from '../core/router';
import { aiFeature } from './ai';
import { calcFeature } from './calc';
import { estimateFeature } from './estimate';
import { libraryFeature } from './library';
import { measureFeature } from './measure';
import { projectsFeature } from './projects';
import { scanFeature } from './scan';
import { shellFeature } from './shell';
import { studioFeature } from './studio';
import { tourFeature } from './tour';

/** Every feature module. Adding a feature = create its folder + index.ts and list it here. */
export const FEATURES: readonly FeatureModule[] = [
  shellFeature,
  calcFeature,
  studioFeature,
  libraryFeature,
  tourFeature,
  scanFeature,
  aiFeature,
  estimateFeature,
  projectsFeature,
  measureFeature,
];

/** Route → screen map consumed by <RouterOutlet/>. */
export const SCREENS: ScreenMap = Object.assign({}, ...FEATURES.map((f) => f.screens)) as ScreenMap;
