import { useCallback, useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { common, translate, useLang } from '../core/i18n';
import { startNetworkWatch } from '../core/network';
import { ROUTES } from '../core/routes';
import { handleBack, resetTo, RouterOutlet, setRootBackHandler, startBrowserHistory, useTopRoute } from '../core/router';
import { getSettings } from '../core/settings';
import { startThemeSync } from '../core/theme/theme';
import { BottomNav, confirmDialog, DialogHost, OfflineBanner, ScreenPlaceholder, ToastHost } from '../core/ui';
import { SCREENS } from '../features/registry';
import { Splash } from '../features/shell';

function NotFound() {
  return <ScreenPlaceholder title={translate(common, 'error.notFound')} />;
}

async function askExit(): Promise<void> {
  const ok = await confirmDialog({
    title: translate(common, 'exit.title'),
    message: translate(common, 'exit.message'),
    confirmLabel: translate(common, 'exit.confirm'),
    icon: 'logout',
  });
  if (ok && Capacitor.isNativePlatform()) await CapApp.exitApp();
}

/** One-time platform wiring: theme, network, back button, native splash. */
function usePlatformSetup(): void {
  useEffect(() => {
    const stopTheme = startThemeSync();
    const stopNet = startNetworkWatch();
    setRootBackHandler(() => void askExit());
    let stopBack: () => void = () => undefined;
    if (Capacitor.isNativePlatform()) {
      const handle = CapApp.addListener('backButton', () => handleBack());
      stopBack = () => void handle.then((h) => h.remove());
      void SplashScreen.hide({ fadeOutDuration: 200 }).catch(() => undefined);
    } else {
      stopBack = startBrowserHistory();
    }
    return () => {
      stopTheme();
      stopNet();
      stopBack();
    };
  }, []);
}

export function App() {
  const [booting, setBooting] = useState(true);
  const lang = useLang();
  const top = useTopRoute();
  usePlatformSetup();

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const finishBoot = useCallback(() => {
    if (!getSettings().onboardingDone) resetTo('onboarding');
    setBooting(false);
  }, []);

  const showNav = top.name !== 'calcHub' && Boolean((ROUTES[top.name] as { nav?: boolean }).nav);

  return (
    <div className="app">
      <OfflineBanner />
      <RouterOutlet screens={SCREENS} NotFound={NotFound} />
      {showNav && <BottomNav />}
      <ToastHost aboveNav={showNav} />
      <DialogHost />
      {booting && <Splash onDone={finishBoot} />}
    </div>
  );
}
