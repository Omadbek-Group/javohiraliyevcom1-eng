import type { GraphicsQuality } from './settings';

/**
 * Shared render budget per graphics quality. Every three.js feature (studio, library, tour, scan, ai)
 * MUST read these instead of inventing its own numbers so weak phones stay smooth everywhere.
 */
export interface GraphicsPreset {
  /** Upper bound for renderer.setPixelRatio(min(devicePixelRatio, maxPixelRatio)). */
  maxPixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  /** Max texture edge in px for generated/loaded textures. */
  textureSize: number;
  /** Segment count hint for curved geometry (cylinders, spheres). */
  curveSegments: number;
  /** Anisotropic filtering level for floor/wall textures. */
  anisotropy: number;
  /** Video export height cap (tour MP4). */
  maxVideoHeight: 480 | 720 | 1080;
}

export const GRAPHICS_PRESETS: Readonly<Record<GraphicsQuality, GraphicsPreset>> = {
  low: { maxPixelRatio: 1, antialias: false, shadows: false, shadowMapSize: 512, textureSize: 256, curveSegments: 8, anisotropy: 1, maxVideoHeight: 480 },
  medium: { maxPixelRatio: 1.5, antialias: true, shadows: true, shadowMapSize: 1024, textureSize: 512, curveSegments: 16, anisotropy: 4, maxVideoHeight: 720 },
  high: { maxPixelRatio: 2, antialias: true, shadows: true, shadowMapSize: 2048, textureSize: 1024, curveSegments: 24, anisotropy: 8, maxVideoHeight: 1080 },
};
