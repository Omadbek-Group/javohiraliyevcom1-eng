import { useEffect, useState } from 'react';
import { LogoMark } from '../../core/brand';
import { getDB } from '../../core/db';
import { useT } from '../../core/i18n';
import { prefersReducedMotion } from '../../core/theme/theme';
import { toast } from '../../core/ui';
import { shellI18n } from './i18n';
import './splash.css';

export interface SplashProps {
  /** Called once the intro animation is over AND local storage is ready. */
  onDone: () => void;
}

/** Logo intro length; the splash never closes before it, and never before the database is open. */
const INTRO_MS = 1100;
const REDUCED_INTRO_MS = 150;
const EXIT_MS = 280;
/** After this long without being ready we say what we are waiting for (no fake percentage). */
const SLOW_MS = 2500;
/** Fonts are bundled; never hold the app hostage to them. */
const FONT_WAIT_CAP_MS = 1500;

// Settings are read synchronously from localStorage at import time; the database opens in parallel with the intro.
const dbReady: Promise<boolean> = getDB().then(
  () => true,
  () => false,
);

function fontsReady(): Promise<void> {
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!fonts?.ready) return Promise.resolve();
  const cap = new Promise<void>((resolve) => setTimeout(resolve, FONT_WAIT_CAP_MS));
  return Promise.race([fonts.ready.then(() => undefined), cap]);
}

/**
 * Animated in-app splash shown on every cold start right after the native splash hides.
 * Real readiness: IndexedDB open + bundled fonts loaded (settings are already loaded synchronously).
 */
export function Splash({ onDone }: SplashProps) {
  const t = useT(shellI18n);
  const [leaving, setLeaving] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let alive = true;
    const reduce = prefersReducedMotion();
    const intro = new Promise<void>((resolve) => setTimeout(resolve, reduce ? REDUCED_INTRO_MS : INTRO_MS));
    const slowTimer = setTimeout(() => alive && setSlow(true), SLOW_MS);
    let exitTimer: ReturnType<typeof setTimeout> | undefined;
    void Promise.all([intro, dbReady, fontsReady()]).then(([, dbOk]) => {
      if (!alive) return;
      clearTimeout(slowTimer);
      if (!dbOk) toast.error(t('splash.dbError'));
      setLeaving(true);
      exitTimer = setTimeout(onDone, reduce ? 0 : EXIT_MS);
    });
    return () => {
      alive = false;
      clearTimeout(slowTimer);
      clearTimeout(exitTimer);
    };
    // the splash runs once per cold start; `t` only changes with the language
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onDone]);

  return (
    <div className={leaving ? 'shell-splash is-leaving' : 'shell-splash'}>
      <div className="shell-splash__glow" aria-hidden="true" />
      <div className="shell-splash__brand">
        <div className="shell-splash__mark">
          <LogoMark size={104} tone="onDark" />
        </div>
        <p className="shell-splash__word" role="img" aria-label="USTA360">
          <span aria-hidden="true">
            USTA<span className="shell-splash__accent">360</span>
          </span>
        </p>
        <p className="shell-splash__tagline">{t('splash.tagline')}</p>
      </div>
      <p className={slow ? 'shell-splash__status is-visible' : 'shell-splash__status'} role="status" aria-live="polite">
        {slow ? t('splash.preparing') : ''}
      </p>
    </div>
  );
}
