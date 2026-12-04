import { useEffect } from 'react';
import { LogoMark } from '../../core/brand';
import { prefersReducedMotion } from '../../core/theme/theme';

export interface SplashProps {
  /** Called once the intro animation is over. */
  onDone: () => void;
}

const SPLASH_MS = 1100;

/**
 * Animated in-app splash shown on every cold start right after the native splash hides.
 * (Shell agent owns this file and may refine the animation; keep the `onDone` contract.)
 */
export function Splash({ onDone }: SplashProps) {
  useEffect(() => {
    const t = setTimeout(onDone, prefersReducedMotion() ? 200 : SPLASH_MS);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="boot-splash" role="presentation">
      <div className="boot-splash__mark">
        <LogoMark size={96} tone="onDark" />
      </div>
      <p className="boot-splash__word" aria-label="USTA360">
        USTA<span>360</span>
      </p>
    </div>
  );
}
