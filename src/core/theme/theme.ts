import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useSettings, getSettings, settingsStore, type ThemeSetting } from '../settings';

export type ResolvedTheme = 'light' | 'dark';

const media = (): MediaQueryList | null =>
  typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export const resolveTheme = (setting: ThemeSetting): ResolvedTheme =>
  setting === 'system' ? (media()?.matches ? 'dark' : 'light') : setting;

/** Background color of the top area per theme (status bar + meta theme-color follow it). */
const BAR_COLORS: Readonly<Record<ResolvedTheme, string>> = { light: '#F5F6F8', dark: '#0A1322' };

async function syncStatusBar(theme: ResolvedTheme): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: BAR_COLORS[theme] });
  } catch {
    /* Android 15+ edge-to-edge ignores background color — style alone is enough */
  }
}

export function applyTheme(setting: ThemeSetting = getSettings().theme): ResolvedTheme {
  const theme = resolveTheme(setting);
  const root = document.documentElement;
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLORS[theme]);
  void syncStatusBar(theme);
  return theme;
}

/** Applies the theme now and keeps it in sync with the setting and the OS (for "system"). */
export function startThemeSync(): () => void {
  applyTheme();
  let last = getSettings().theme;
  const unsub = settingsStore.subscribe(() => {
    const next = getSettings().theme;
    if (next !== last) {
      last = next;
      applyTheme(next);
    }
  });
  const mq = media();
  const onChange = () => {
    if (getSettings().theme === 'system') applyTheme('system');
  };
  mq?.addEventListener('change', onChange);
  return () => {
    unsub();
    mq?.removeEventListener('change', onChange);
  };
}

/** Resolved theme for components that draw on canvas (three.js clear color, charts). */
export function useResolvedTheme(): ResolvedTheme {
  return resolveTheme(useSettings((s) => s.theme));
}

/** Reads a CSS token value at runtime (e.g. for three.js / canvas colors). */
export function cssVar(name: `--${string}`): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
