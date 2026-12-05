import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'uz.usta360.app',
  appName: 'USTA360',
  webDir: 'dist',
  android: {
    // https://localhost origin: secure context (crypto.randomUUID, getUserMedia, WebCodecs) + stable IndexedDB origin
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 3000,
      // App.tsx hides it as soon as the web app has rendered (then the animated in-app splash runs)
      launchAutoHide: false,
      backgroundColor: '#13233F',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      style: 'DARK', // light icons on the navy launch background; theme.ts syncs at runtime
      backgroundColor: '#13233F',
      overlaysWebView: false,
    },
    // Live updates from our own GitHub "updates" branch (src/core/liveUpdate.ts); no Capgo cloud, no stats.
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: '',
    },
    Keyboard: {
      resize: 'native',
      resizeOnFullScreen: true,
    },
  },
};

export default config;
