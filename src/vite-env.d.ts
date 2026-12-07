/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend URL baked into release builds, e.g. https://<user>-usta360-api.hf.space */
  readonly VITE_SERVER_URL?: string;
  readonly VITE_SCAN_SERVER_URL?: string;
  /** Live-update bundle version (YYYYMMDDHHmm) stamped by scripts/publish-update.sh and APK builds. */
  readonly VITE_BUNDLE_VERSION?: string;
}
