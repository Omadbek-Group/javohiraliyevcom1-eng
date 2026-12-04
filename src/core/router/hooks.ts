import { createContext, useContext, useEffect, useRef } from 'react';
import type { RouteName, RouteParams } from '../routes';
import { useStore } from '../store';
import { pushBackHandler, routerStore, type BackHandler, type RouteEntry } from './router';

/** The entry a screen was rendered for (stable during its exit animation). */
export const RouteContext = createContext<RouteEntry | null>(null);

/** Current screen's route entry. Inside a screen this is the screen's own entry. */
export function useRoute(): RouteEntry {
  const own = useContext(RouteContext);
  const top = useStore(routerStore, (s) => s.stack[s.stack.length - 1] as RouteEntry);
  return own ?? top;
}

/** Typed params of the current screen: const { id } = useParams<'calcDetail'>(). */
export function useParams<N extends RouteName>(): RouteParams<N> {
  return useRoute().params as RouteParams<N>;
}

export const useQuery = (): Record<string, string> => useRoute().query;

/** Top-of-stack entry (for app chrome like the bottom nav). */
export const useTopRoute = (): RouteEntry => useStore(routerStore, (s) => s.stack[s.stack.length - 1] as RouteEntry);

/** True while the calling screen is the visible top screen. */
export function useIsActiveScreen(): boolean {
  const own = useContext(RouteContext);
  const topKey = useStore(routerStore, (s) => (s.stack[s.stack.length - 1] as RouteEntry).key);
  return !own || own.key === topKey;
}

/**
 * Intercepts Android back / browser back while `enabled`. The handler always sees fresh props.
 * Return `false` from the handler to let back continue to the router.
 */
export function useBackHandler(handler: BackHandler, enabled = true): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!enabled) return undefined;
    return pushBackHandler(() => ref.current());
  }, [enabled]);
}
