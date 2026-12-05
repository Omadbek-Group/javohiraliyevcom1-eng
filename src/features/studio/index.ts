import { lazy } from 'react';
import type { FeatureModule } from '../../core/feature';
import { studioI18n } from './i18n';

const hub = () => import('./screens/Hub');

export const studioFeature: FeatureModule = {
  id: 'studio',
  i18n: [studioI18n],
  screens: {
    studioHub: lazy(async () => ({ default: (await hub()).StudioHub })),
    studioTemplates: lazy(async () => ({ default: (await hub()).StudioTemplates })),
    // Editor pulls in three.js — keep it in its own lazy chunk.
    studioEditor: lazy(async () => ({ default: (await import('./screens/Editor')).StudioEditor })),
  },
};
