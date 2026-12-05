import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../../../core/graphics';
import type { GraphicsQuality } from '../../../core/settings';
import { getTextureSet } from '../textures/textures';
import { findMaterialDef, type MaterialDef } from './catalog';

export class UnknownMaterialError extends Error {
  constructor(readonly materialId: string) {
    super(`Unknown material: ${materialId}`);
    this.name = 'UnknownMaterialError';
  }
}

/**
 * Builds a NEW MeshStandardMaterial for a catalog material. Textures are shared from the cache and
 * repeat every `tileSizeM` meters — geometry UVs are expected in meters.
 * Low quality: albedo only. Medium: + normal map. High: + normal + roughness maps.
 */
export function buildMaterial(def: MaterialDef, quality: GraphicsQuality): THREE.MeshStandardMaterial {
  const preset = GRAPHICS_PRESETS[quality];
  const transparent = def.opacity != null && def.opacity < 1;
  const mat = new THREE.MeshStandardMaterial({
    color: def.pattern.type === 'none' ? new THREE.Color(def.baseColor) : 0xffffff,
    roughness: def.roughness,
    metalness: def.metalness,
    transparent,
    opacity: def.opacity ?? 1,
    depthWrite: !transparent,
    side: transparent ? THREE.DoubleSide : THREE.FrontSide,
  });
  mat.name = `material:${def.id}`;
  mat.userData = { materialId: def.id, quality, tileSizeM: def.tileSizeM };
  if (def.pattern.type === 'none') return mat;

  const set = getTextureSet(def.id, def.pattern, def.baseColor, preset.textureSize, preset.anisotropy);
  const repeat = 1 / def.tileSizeM;
  const use = (t: THREE.DataTexture): THREE.DataTexture => {
    t.repeat.set(repeat, repeat);
    return t;
  };
  mat.map = use(set.map);
  if (quality !== 'low') {
    mat.normalMap = use(set.normalMap);
    mat.normalScale.set(1, 1);
  }
  if (quality === 'high') {
    mat.roughnessMap = use(set.roughnessMap);
    // the map carries the absolute roughness; keep the catalog value as the overall scale reference
    mat.roughness = 1;
  }
  return mat;
}

export function createCatalogMaterial(id: string, quality: GraphicsQuality): THREE.MeshStandardMaterial {
  const def = findMaterialDef(id);
  if (!def) throw new UnknownMaterialError(id);
  return buildMaterial(def, quality);
}
