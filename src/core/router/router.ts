import {
  buildHash,
  parseLocation,
  ROUTES,
  TAB_ROOTS,
  type ParamRoute,
  type RouteName,
  type RouteParams,
  type StaticRoute,
  type TabId,
} from '../routes';
import { createStore } from '../store';

export interface RouteEntry {
  /** Unique per visit; used for scroll restore and React keys. */
  key: string;
  name: RouteName;
  params: Record<string, string>;
  query: Record<string, string>;
}

export type NavAction = 'init' | 'push' | 'pop' | 'replace' | 'reset' | 'tab';

export interface RouterState {
  stack: readonly RouteEntry[];
  action: NavAction;
}

export interface NavigateOptions {
  query?: Record<string, string>;
  /** Replace the current entry instead of pushing (e.g. wizard steps that must not be revisited with back). */
  replace?: boolean;
}

let seq = 0;
const makeEntry = (name: RouteName, params: Record<string, string> = {}, query: Record<string, string> = {}): RouteEntry => ({
  key: `${name}-${Date.now().toString(36)}-${(seq += 1)}`,
  name,
  params,
  query,
});

function initialEntry(): RouteEntry {
  const parsed = typeof location === 'undefined' ? null : parseLocation(location.hash);
  return parsed ? makeEntry(parsed.name, parsed.params, parsed.query) : makeEntry('home');
}

export const routerStore = createStore<RouterState>({ stack: [initialEntry()], action: 'init' });

export const currentEntry = (): RouteEntry => routerStore.get().stack[routerStore.get().stack.length - 1] as RouteEntry;

function syncUrl(): void {
  if (typeof history === 'undefined') return;
  const e = currentEntry();
  try {
    history.replaceState(history.state, '', buildHash(e.name, e.params, e.query));
  } catch {
    /* sandboxed iframes may forbid replaceState — routing still works in memory */
  }
}

function commit(stack: RouteEntry[], action: NavAction): void {
  routerStore.set({ stack, action });
  syncUrl();
}

type NavArgs<N extends RouteName> = N extends ParamRoute ? [params: RouteParams<N>, options?: NavigateOptions] : [params?: RouteParams<N>, options?: NavigateOptions];

/** Typed navigation: navigate('calcDetail', { id: 'brick' }), navigate('settings'). */
export function navigate<N extends RouteName>(name: N, ...args: NavArgs<N>): void {
  const [params, options] = args as [Record<string, string> | undefined, NavigateOptions | undefined];
  const entry = makeEntry(name, params ?? {}, options?.query ?? {});
  const stack = routerStore.get().stack;
  if (options?.replace) commit([...stack.slice(0, -1), entry], 'replace');
  else commit([...stack, entry], 'push');
}

/** Screens that stand alone at the bottom of the stack (back from them = exit dialog). */
const STANDALONE_ROOTS: readonly RouteName[] = ['home', 'onboarding'];

/** Replaces the whole stack, e.g. after onboarding: resetTo('home'). Other routes get [home, route]. */
export function resetTo<N extends StaticRoute>(name: N, options?: NavigateOptions): void {
  const entry = makeEntry(name, {}, options?.query ?? {});
  commit(STANDALONE_ROOTS.includes(name) ? [entry] : [makeEntry('home'), entry], 'reset');
}

/** Bottom-nav tab switch: stack becomes [home] or [home, tabRoot] so back always lands on home. */
export function switchTab(tab: TabId): void {
  const root = TAB_ROOTS[tab];
  const cur = currentEntry();
  if (cur.name === root && routerStore.get().stack.length <= 2) return;
  commit(root === 'home' ? [makeEntry('home')] : [makeEntry('home'), makeEntry(root)], 'tab');
}

/** Pops one screen. Returns false when already at the root. */
export function goBack(): boolean {
  const stack = routerStore.get().stack;
  if (stack.length > 1) {
    commit(stack.slice(0, -1), 'pop');
    return true;
  }
  const cur = stack[0];
  if (cur && cur.name !== 'home' && cur.name !== 'onboarding') {
    commit([makeEntry('home')], 'pop');
    return true;
  }
  return false;
}

/* ------------------------------------------------------------------ back handlers */

/** Return `false` to let the next handler (or navigation) handle back; anything else = handled. */
export type BackHandler = () => boolean | void;
const backHandlers: { id: number; fn: BackHandler }[] = [];
let handlerSeq = 0;

/** Registers a back handler (sheets, modals, editors with unsaved state). Latest registered runs first. */
export function pushBackHandler(fn: BackHandler): () => void {
  const id = (handlerSeq += 1);
  backHandlers.push({ id, fn });
  return () => {
    const i = backHandlers.findIndex((h) => h.id === id);
    if (i >= 0) backHandlers.splice(i, 1);
  };
}

let rootBackHandler: () => void = () => undefined;
/** Called when back is pressed on the root screen (App shows the "exit?" dialog). */
export function setRootBackHandler(fn: () => void): void {
  rootBackHandler = fn;
}

/** Hardware / browser back: overlays first, then the stack, then the root handler. */
export function handleBack(): void {
  for (let i = backHandlers.length - 1; i >= 0; i -= 1) {
    const h = backHandlers[i];
    if (h && h.fn() !== false) return;
  }
  if (!goBack()) rootBackHandler();
}

/* ------------------------------------------------------------------ scroll memory */

const scrollMemory = new Map<string, number>();
export const saveScroll = (key: string, top: number): void => {
  scrollMemory.set(key, top);
};
export const readScroll = (key: string): number => scrollMemory.get(key) ?? 0;

/* ------------------------------------------------------------------ browser wiring */

let started = false;

/**
 * Wires browser history so the web build's back button / manual hash edits work.
 * On native Android, App.tsx routes the hardware back button to handleBack() instead.
 */
export function startBrowserHistory(): () => void {
  if (started || typeof window === 'undefined') return () => undefined;
  started = true;
  syncUrl();
  // Entries we created carry a marker; a fresh entry from a typed hash or a link has state === null.
  history.replaceState({ usta: 'base' }, '', location.hash);
  history.pushState({ usta: 'guard' }, '', location.hash);
  const onPop = (e: PopStateEvent) => {
    const marker = (e.state as { usta?: unknown } | null)?.usta;
    if (marker !== 'guard' && marker !== 'base') {
      // Forward navigation to a new hash — adopt it as our guard; the hashchange handler pushes the route.
      history.replaceState({ usta: 'guard' }, '', location.hash);
      return;
    }
    handleBack();
    history.pushState({ usta: 'guard' }, '', location.hash);
  };
  const onHash = () => {
    const parsed = parseLocation(location.hash);
    const cur = currentEntry();
    if (!parsed || (parsed.name === cur.name && JSON.stringify(parsed.params) === JSON.stringify(cur.params))) return;
    commit([...routerStore.get().stack, makeEntry(parsed.name, parsed.params, parsed.query)], 'push');
  };
  window.addEventListener('popstate', onPop);
  window.addEventListener('hashchange', onHash);
  return () => {
    started = false;
    window.removeEventListener('popstate', onPop);
    window.removeEventListener('hashchange', onHash);
  };
}

export const isTabRoot = (name: RouteName): boolean => Boolean((ROUTES[name] as { nav?: boolean }).nav);
