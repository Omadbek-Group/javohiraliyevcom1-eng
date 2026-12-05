import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

/**
 * Over-the-air updates of the web layer (screens and logic) without sending a new APK.
 * scripts/publish-update.sh pushes dist as a zip + latest.json to the repo's "updates" branch; the app downloads a
 * newer bundle in the background (SHA-256 checked) and switches to it on the next launch. Native (Java) changes
 * still need an APK. If a new bundle fails to start, the plugin rolls back because notifyAppReady never ran.
 */
const MANIFEST_URL = 'https://raw.githubusercontent.com/Omadbek-Group/javohiraliyevcom1-eng/updates/latest.json';
const MANIFEST_TIMEOUT_MS = 15_000;
const VERSION_RE = /^\d{12}$/;
const SHA256_RE = /^[0-9a-f]{64}$/;
const ZIP_PREFIX = 'https://raw.githubusercontent.com/Omadbek-Group/javohiraliyevcom1-eng/updates/';

export interface UpdateManifest {
  version: string;
  url: string;
  checksum: string;
}

export const currentBundleVersion = (): string => import.meta.env.VITE_BUNDLE_VERSION ?? '0';

/** Validates the downloaded manifest: only our own branch, a sane version and a real SHA-256 are accepted. */
export function parseManifest(data: unknown): UpdateManifest | null {
  if (!data || typeof data !== 'object') return null;
  const { version, url, checksum } = data as Record<string, unknown>;
  if (typeof version !== 'string' || !VERSION_RE.test(version)) return null;
  if (typeof url !== 'string' || !url.startsWith(ZIP_PREFIX) || !url.endsWith('.zip')) return null;
  if (typeof checksum !== 'string' || !SHA256_RE.test(checksum)) return null;
  return { version, url, checksum };
}

/** Versions are fixed-width timestamps, so string order is time order. */
export const isNewer = (candidate: string, current: string): boolean => candidate > current;

async function fetchManifest(): Promise<UpdateManifest | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), MANIFEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${MANIFEST_URL}?t=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
    return res.ok ? parseManifest(await res.json()) : null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Call once at startup. Confirms the running bundle works, then fetches a newer one if published.
 * Never throws: an update problem must not break the app.
 */
export async function runLiveUpdate(): Promise<void> {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('CapacitorUpdater')) return;
  try {
    await CapacitorUpdater.notifyAppReady();
    const manifest = await fetchManifest();
    if (!manifest || !isNewer(manifest.version, currentBundleVersion())) return;
    const bundle = await CapacitorUpdater.download({ url: manifest.url, version: manifest.version, checksum: manifest.checksum });
    await CapacitorUpdater.next({ id: bundle.id });
  } catch {
    // offline, GitHub unreachable or a bad download: keep running the current bundle, retry on next launch
  }
}
