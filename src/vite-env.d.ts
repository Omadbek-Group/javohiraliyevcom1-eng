/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend URL baked into release builds, e.g. https://<user>-usta360-api.hf.space */
  readonly VITE_SERVER_URL?: string;
}
