import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import type { RouteName } from '../routes';
import { useStore } from '../store';
import { prefersReducedMotion } from '../theme/theme';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { PageSkeleton } from '../ui/feedback';
import { cx } from '../ui/cx';
import { RouteContext } from './hooks';
import { isTabRoot, readScroll, routerStore, saveScroll, type NavAction, type RouteEntry } from './router';

/** Props every screen receives (typed access is also available via useParams<'name'>()). */
export interface ScreenComponentProps {
  params: Record<string, string>;
  query: Record<string, string>;
}
export type ScreenComponent = ComponentType<ScreenComponentProps>;
export type ScreenMap = Partial<Record<RouteName, ScreenComponent>>;

interface Layer {
  entry: RouteEntry;
  anim: string;
  exiting: boolean;
}

const ANIMS: Record<NavAction, [enter: string, exit: string]> = {
  init: ['', ''],
  push: ['anim-push-in', 'anim-push-out'],
  pop: ['anim-pop-in', 'anim-pop-out'],
  replace: ['anim-fade-in', 'anim-fade-out'],
  reset: ['anim-fade-in', 'anim-fade-out'],
  tab: ['anim-fade-in', 'anim-fade-out'],
};
const EXIT_FALLBACK_MS = 420;

function Page({ layer, screens, onExited, NotFound }: { layer: Layer; screens: ScreenMap; onExited: (key: string) => void; NotFound: ScreenComponent }) {
  const { entry, anim, exiting } = layer;
  const ref = useRef<HTMLElement>(null);
  const Screen = screens[entry.name] ?? NotFound;

  // Restore scroll for revisited entries; content may arrive later (lazy chunk), so retry a few frames.
  useLayoutEffect(() => {
    const target = readScroll(entry.key);
    if (!target || !ref.current) return undefined;
    let tries = 0;
    let raf = 0;
    const apply = () => {
      const el = ref.current;
      if (!el) return;
      el.scrollTop = target;
      if (Math.abs(el.scrollTop - target) > 2 && tries < 30) {
        tries += 1;
        raf = requestAnimationFrame(apply);
      }
    };
    apply();
    return () => cancelAnimationFrame(raf);
  }, [entry.key]);

  useEffect(() => {
    if (!exiting) return undefined;
    const t = setTimeout(() => onExited(entry.key), EXIT_FALLBACK_MS);
    return () => clearTimeout(t);
  }, [exiting, entry.key, onExited]);

  return (
    <section
      ref={ref}
      className={cx('page', anim, exiting && 'page--exiting', isTabRoot(entry.name) && 'page--with-nav', entry.name === 'calcHub' && 'page--calculator')}
      aria-hidden={exiting || undefined}
      inert={exiting || undefined}
      onScroll={(e) => {
        if (!exiting) saveScroll(entry.key, (e.currentTarget as HTMLElement).scrollTop);
      }}
      onAnimationEnd={(e) => {
        if (exiting && e.target === e.currentTarget) onExited(entry.key);
      }}
    >
      <RouteContext.Provider value={entry}>
        <ErrorBoundary resetKey={entry.key}>
          <Suspense fallback={<PageSkeleton />}>
            <Screen params={entry.params} query={entry.query} />
          </Suspense>
        </ErrorBoundary>
      </RouteContext.Provider>
    </section>
  );
}

/** Renders the top route with push/pop/fade transitions. Only the top screen stays mounted. */
export function RouterOutlet({ screens, NotFound }: { screens: ScreenMap; NotFound: ScreenComponent }) {
  const { stack, action } = useStore(routerStore);
  const top = stack[stack.length - 1] as RouteEntry;
  const [layers, setLayers] = useState<Layer[]>([{ entry: top, anim: '', exiting: false }]);

  useEffect(() => {
    setLayers((prev) => {
      const current = prev.find((l) => !l.exiting);
      if (current?.entry.key === top.key) return prev;
      const reduce = prefersReducedMotion();
      const [enter, exit] = ANIMS[action];
      const entering: Layer = { entry: top, anim: reduce ? '' : enter, exiting: false };
      if (reduce || !current) return [entering];
      const leaving: Layer = { ...current, anim: exit, exiting: true };
      // pop: the leaving page slides out ON TOP of the revealed page
      return action === 'pop' ? [entering, leaving] : [leaving, entering];
    });
  }, [top, action]);

  const onExited = useRef((key: string) => setLayers((prev) => prev.filter((l) => l.entry.key !== key))).current;

  return (
    <div className="outlet">
      {layers.map((layer) => (
        <Page key={layer.entry.key} layer={layer} screens={screens} onExited={onExited} NotFound={NotFound} />
      ))}
    </div>
  );
}
