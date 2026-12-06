/**
 * Route table for EVERY screen. Paths are hash paths ("#/calc/brick").
 * - `owner`: feature folder that provides the screen (see docs/ARCHITECTURE.md ownership table).
 * - `tab`: bottom-nav section highlighted while this route is visible.
 * - `nav`: true only for the 5 tab roots — the bottom nav is shown only there.
 * Param segments (":id") are typed automatically: navigate('calcDetail', { id: 'brick' }).
 */
export type FeatureId = 'shell' | 'calc' | 'studio' | 'library' | 'tour' | 'scan' | 'ai' | 'estimate' | 'projects' | 'native';
export type TabId = 'home' | 'calc' | 'studio' | 'projects' | 'profile';

export interface RouteDef {
  readonly path: string;
  readonly owner: FeatureId;
  readonly tab: TabId;
  readonly nav?: boolean;
}

export const ROUTES = {
  // shell
  home: { path: '/', owner: 'shell', tab: 'home', nav: true },
  search: { path: '/search', owner: 'shell', tab: 'home' },
  notifications: { path: '/notifications', owner: 'shell', tab: 'home' },
  onboarding: { path: '/onboarding', owner: 'shell', tab: 'home' },
  language: { path: '/language', owner: 'shell', tab: 'profile' },
  role: { path: '/role', owner: 'shell', tab: 'profile' },
  profile: { path: '/profile', owner: 'shell', tab: 'profile', nav: true },
  settings: { path: '/settings', owner: 'shell', tab: 'profile' },
  backup: { path: '/backup', owner: 'shell', tab: 'profile' },
  help: { path: '/help', owner: 'shell', tab: 'profile' },
  privacy: { path: '/privacy', owner: 'shell', tab: 'profile' },
  about: { path: '/about', owner: 'shell', tab: 'profile' },
  // calc (Usta PRO)
  calcHub: { path: '/calc', owner: 'calc', tab: 'calc', nav: true },
  calcDetail: { path: '/calc/:id', owner: 'calc', tab: 'calc' },
  calcResult: { path: '/calc/:id/result', owner: 'calc', tab: 'calc' },
  savedCalculations: { path: '/calculations', owner: 'calc', tab: 'profile' },
  // studio
  studioHub: { path: '/studio', owner: 'studio', tab: 'studio', nav: true },
  studioEditor: { path: '/studio/editor/:projectId', owner: 'studio', tab: 'studio' },
  studioTemplates: { path: '/studio/templates', owner: 'studio', tab: 'studio' },
  // library
  library: { path: '/library', owner: 'library', tab: 'studio' },
  // tour
  tour: { path: '/tour/:projectId', owner: 'tour', tab: 'studio' },
  savedVideos: { path: '/videos', owner: 'tour', tab: 'profile' },
  // scan
  scanHub: { path: '/scan', owner: 'scan', tab: 'home' },
  scanDims: { path: '/scan/dims', owner: 'scan', tab: 'home' },
  scanVideo: { path: '/scan/video', owner: 'scan', tab: 'home' },
  scanRecord: { path: '/scan/record', owner: 'scan', tab: 'home' },
  scanUpload: { path: '/scan/upload', owner: 'scan', tab: 'home' },
  scanJob: { path: '/scan/job/:jobId', owner: 'scan', tab: 'home' },
  scanResult: { path: '/scan/result/:jobId', owner: 'scan', tab: 'home' },
  // ai
  aiArchitect: { path: '/ai/architect', owner: 'ai', tab: 'home' },
  aiArchitectResult: { path: '/ai/architect/result', owner: 'ai', tab: 'home' },
  aiRemont: { path: '/ai/remont', owner: 'ai', tab: 'home' },
  // estimate + materials
  estimates: { path: '/estimates', owner: 'estimate', tab: 'home' },
  estimateDetail: { path: '/estimates/:id', owner: 'estimate', tab: 'home' },
  materials: { path: '/materials', owner: 'estimate', tab: 'home' },
  materialDetail: { path: '/materials/:id', owner: 'estimate', tab: 'home' },
  // projects + masters + auth
  projects: { path: '/projects', owner: 'projects', tab: 'projects', nav: true },
  projectNew: { path: '/projects/new', owner: 'projects', tab: 'projects' },
  projectNewDetails: { path: '/projects/new/:type', owner: 'projects', tab: 'projects' },
  projectNewSuccess: { path: '/projects/created/:id', owner: 'projects', tab: 'projects' },
  projectDetail: { path: '/project/:id', owner: 'projects', tab: 'projects' },
  progress: { path: '/progress/:projectId', owner: 'projects', tab: 'projects' },
  masters: { path: '/masters', owner: 'projects', tab: 'home' },
  masterDetail: { path: '/master/:id', owner: 'projects', tab: 'home' },
  masterRegister: { path: '/masters/register', owner: 'projects', tab: 'home' },
  login: { path: '/login', owner: 'projects', tab: 'profile' },
  // native (Aqlli metr)
  measure: { path: '/measure', owner: 'native', tab: 'calc' },
  measureManual: { path: '/measure/manual', owner: 'native', tab: 'calc' },
  measurements: { path: '/measurements', owner: 'native', tab: 'calc' },
} as const satisfies Record<string, RouteDef>;

export type RouteName = keyof typeof ROUTES;
export type PathOf<N extends RouteName> = (typeof ROUTES)[N]['path'];

type ParamNames<P extends string> = P extends `${string}:${infer Param}/${infer Rest}`
  ? Param | ParamNames<`/${Rest}`>
  : P extends `${string}:${infer Param}`
    ? Param
    : never;

/** `{ id: string }` for '/calc/:id', `Record<string, never>` for static paths. */
export type RouteParams<N extends RouteName> = [ParamNames<PathOf<N>>] extends [never]
  ? Record<string, never>
  : { [K in ParamNames<PathOf<N>>]: string };

/** Routes that need params (navigate() then requires the params argument). */
export type ParamRoute = { [N in RouteName]: [ParamNames<PathOf<N>>] extends [never] ? never : N }[RouteName];
export type StaticRoute = Exclude<RouteName, ParamRoute>;

export const TAB_ROOTS: Readonly<Record<TabId, RouteName>> = {
  home: 'home',
  calc: 'calcHub',
  studio: 'studioHub',
  projects: 'projects',
  profile: 'profile',
};
export const TAB_ORDER: readonly TabId[] = ['home', 'calc', 'studio', 'projects', 'profile'];

export const ROUTE_NAMES = Object.keys(ROUTES) as RouteName[];

/** Builds "/calc/brick" from a route name + params (params are URI-encoded). */
export function buildPath(name: RouteName, params: Record<string, string> = {}): string {
  return ROUTES[name].path.replace(/:(\w+)/g, (_m, key: string) => {
    const v = params[key];
    if (v === undefined || v === '') throw new Error(`Missing route param "${key}" for ${name}`);
    return encodeURIComponent(v);
  });
}

export interface MatchedRoute {
  name: RouteName;
  params: Record<string, string>;
}

/** Static segments win over params, so '/masters/register' never matches a param route. */
export function matchPath(pathname: string): MatchedRoute | null {
  const parts = pathname.split('/').filter(Boolean);
  let best: { m: MatchedRoute; score: number } | null = null;
  for (const name of ROUTE_NAMES) {
    const segs = ROUTES[name].path.split('/').filter(Boolean);
    if (segs.length !== parts.length) continue;
    const params: Record<string, string> = {};
    let score = 0;
    let ok = true;
    segs.forEach((seg, i) => {
      const part = parts[i] as string;
      if (seg.startsWith(':')) {
        try {
          params[seg.slice(1)] = decodeURIComponent(part);
        } catch {
          ok = false;
        }
      } else if (seg === part) score += 1;
      else ok = false;
    });
    if (ok && (!best || score > best.score)) best = { m: { name, params }, score };
  }
  return best?.m ?? null;
}

/** Splits "#/calc/brick?from=home" into a matched route + query. Unknown paths → null. */
export function parseLocation(hash: string): (MatchedRoute & { query: Record<string, string> }) | null {
  const raw = hash.replace(/^#/, '') || '/';
  const [pathname = '/', search = ''] = raw.split('?');
  const m = matchPath(pathname);
  if (!m) return null;
  return { ...m, query: Object.fromEntries(new URLSearchParams(search)) };
}

export function buildHash(name: RouteName, params: Record<string, string> = {}, query: Record<string, string> = {}): string {
  const qs = new URLSearchParams(query).toString();
  return `#${buildPath(name, params)}${qs ? `?${qs}` : ''}`;
}
