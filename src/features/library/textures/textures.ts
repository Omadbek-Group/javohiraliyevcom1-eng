import * as THREE from 'three';
import { generatePixels, type TexturePixels } from './generate';
import type { Pattern } from './patterns';

export interface TextureSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

function toTexture(data: Uint8Array, size: number, srgb: boolean, anisotropy: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pixel generation is the expensive part, so generated sets are cached per (key, size) and shared by
 * every material that uses them. A disposed texture is re-uploaded by three.js on next use (its
 * pixel data stays in memory), so callers may safely dispose materials and their textures.
 */
const cache = new Map<string, TextureSet>();
const pixelCache = new Map<string, TexturePixels>();

export function getPixels(key: string, pattern: Pattern, baseHex: string, size: number): TexturePixels {
  const k = `${key}@${size}`;
  let px = pixelCache.get(k);
  if (!px) {
    px = generatePixels(pattern, baseHex, size);
    pixelCache.set(k, px);
  }
  return px;
}

export function getTextureSet(key: string, pattern: Pattern, baseHex: string, size: number, anisotropy: number): TextureSet {
  const k = `${key}@${size}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const px = getPixels(key, pattern, baseHex, size);
  const set: TextureSet = {
    map: toTexture(px.albedo, size, true, anisotropy),
    normalMap: toTexture(px.normal, size, false, anisotropy),
    roughnessMap: toTexture(px.roughness, size, false, anisotropy),
  };
  set.map.name = `${key}:map`;
  cache.set(k, set);
  return set;
}

/** Frees every cached texture and pixel buffer (e.g. when leaving all 3D screens on a low-memory phone). */
export function clearTextureCache(): void {
  cache.forEach((s) => {
    s.map.dispose();
    s.normalMap.dispose();
    s.roughnessMap.dispose();
  });
  cache.clear();
  pixelCache.clear();
}

export const textureCacheSize = (): number => cache.size;
