import type { FeatureId, RouteName } from './routes';
import type { ScreenComponent } from './router/Outlet';

/**
 * What every feature folder exports from its index.ts (see docs/ARCHITECTURE.md).
 * Screens should be React.lazy() so heavy code (three.js, jspdf, mediabunny) loads only on demand.
 * A feature may only register screens for routes whose `owner` is its own id (checked by a unit test).
 */
export interface FeatureModule {
  id: FeatureId;
  screens: Partial<Record<RouteName, ScreenComponent>>;
  /** Translation namespaces this feature defines (importing them registers them). */
  i18n: readonly { readonly ns: string }[];
}
