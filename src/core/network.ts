import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { createStore, useStore } from './store';
import { getSettings, useSettings } from './settings';

interface NetState {
  online: boolean;
}

const netStore = createStore<NetState>({ online: typeof navigator === 'undefined' ? true : navigator.onLine });

/** Device connectivity (ignores the offline-mode setting). */
export const isOnline = (): boolean => netStore.get().online;

/** True when network requests are allowed: device online AND offline mode off. */
export const canUseNetwork = (): boolean => isOnline() && !getSettings().offlineMode;

export const useOnline = (): boolean => useStore(netStore, (s) => s.online);

export function useNetworkAvailable(): boolean {
  const online = useOnline();
  const offlineMode = useSettings((s) => s.offlineMode);
  return online && !offlineMode;
}

/** Starts listening to connectivity changes (called once by App). */
export function startNetworkWatch(): () => void {
  const set = (online: boolean) => netStore.set({ online });
  if (Capacitor.isNativePlatform()) {
    void Network.getStatus().then((s) => set(s.connected)).catch(() => undefined);
    const handle = Network.addListener('networkStatusChange', (s) => set(s.connected));
    return () => {
      void handle.then((h) => h.remove());
    };
  }
  const on = () => set(true);
  const off = () => set(false);
  window.addEventListener('online', on);
  window.addEventListener('offline', off);
  return () => {
    window.removeEventListener('online', on);
    window.removeEventListener('offline', off);
  };
}
