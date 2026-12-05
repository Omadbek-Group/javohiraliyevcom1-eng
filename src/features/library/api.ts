import type * as THREE from 'three';
import type { GraphicsQuality } from '../../core/settings';
import { buildFurniture, FURNITURE_CATALOG, findFurnitureDef, UnknownFurnitureError } from './furniture/catalog';
import { MATERIAL_CATALOG } from './materials/catalog';
import { createCatalogMaterial } from './materials/create';
import { textureCacheSize, clearTextureCache } from './textures/textures';
import { cachedThumbnail, clearThumbnailMemory } from './thumbnails/cache';
import { renderFurnitureThumbnail, renderMaterialThumbnail } from './thumbnails/render';

/**
 * PUBLIC CONTRACT of the library feature (3D furniture + materials). Imports three.js — only lazy 3D
 * screens should import this. Everything is procedural (modeled/generated in code): no downloaded
 * assets, so every object and texture is license-clean. See docs/LIBRARY.md.
 */
export type {
  FurnitureCategory,
  FurnitureCatalogItem,
  MaterialSurface,
  MaterialKind,
  MaterialCatalogItem,
} from './types';
export { disposeLibraryObject } from './dispose';
export { UnknownFurnitureError } from './furniture/catalog';
export { UnknownMaterialError } from './materials/create';

import type { FurnitureCatalogItem, MaterialCatalogItem } from './types';

/** All furniture/equipment models (procedural, optimized). */
export function getFurnitureCatalog(): readonly FurnitureCatalogItem[] {
  return FURNITURE_CATALOG;
}

/**
 * Builds a NEW Object3D for a catalog item, origin at footprint center on the floor, facing +Z (plan +y).
 * One merged mesh per finish (few draw calls); `low` quality drops small details and uses fewer segments.
 * Caller owns it and must dispose geometries/materials when removing it (`disposeLibraryObject`).
 * Throws `UnknownFurnitureError` for an unknown id.
 */
export function createFurnitureObject(id: string, quality: GraphicsQuality): THREE.Object3D {
  const def = findFurnitureDef(id);
  if (!def) throw new UnknownFurnitureError(id);
  return buildFurniture(def, quality);
}

export function getMaterialCatalog(): readonly MaterialCatalogItem[] {
  return MATERIAL_CATALOG;
}

/**
 * Creates a NEW material for a catalog id. Textures (sized by quality: 256/512/1024) are generated
 * once and shared; they repeat every `tileSizeM` meters, so geometry UVs must be in meters.
 * Throws `UnknownMaterialError` for an unknown id (e.g. a `user:` ref — those have no texture).
 */
export function createMaterial(id: string, quality: GraphicsQuality): THREE.Material {
  return createCatalogMaterial(id, quality);
}

/** Cached square preview (data URL) of a material swatch. Rejects when the device cannot draw it. */
export function getMaterialThumbnail(id: string): Promise<string> {
  return cachedThumbnail('material', id, () => renderMaterialThumbnail(id));
}

/** Cached square preview (transparent PNG data URL) of a furniture model. Rejects without WebGL. */
export function getFurnitureThumbnail(id: string): Promise<string> {
  return cachedThumbnail('furniture', id, () => renderFurnitureThumbnail(id));
}

/** Frees shared generated textures and in-memory thumbnails (IndexedDB copies stay). */
export function clearLibraryCaches(): void {
  clearTextureCache();
  clearThumbnailMemory();
}

/** Number of generated texture sets currently held in memory (diagnostics/tests). */
export const libraryTextureCacheSize = (): number => textureCacheSize();
