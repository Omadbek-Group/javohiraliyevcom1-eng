import * as THREE from 'three';
import type { IconName } from '../../core/icons';
import type { GraphicsQuality } from '../../core/settings';

/**
 * PUBLIC CONTRACT of the library feature (3D furniture + materials). Signatures are final;
 * the library agent replaces the minimal bodies. Imports three.js — only 3D features should import this.
 */

export type FurnitureCategory =
  | 'sofa' | 'armchair' | 'table' | 'chair' | 'bed' | 'wardrobe' | 'kitchen' | 'tv' | 'fridge' | 'ac'
  | 'lamp' | 'curtain' | 'rug' | 'plant' | 'bath' | 'tree' | 'outdoor';

export interface FurnitureCatalogItem {
  id: string;
  category: FurnitureCategory;
  /** Key in the "library" i18n namespace, e.g. "furniture.sofa3". */
  nameKey: string;
  icon: IconName;
  /** Real-world bounding size in meters (width = x, depth = plan y, height = up). */
  size: { w: number; d: number; h: number };
  /** Snaps to walls (curtains, AC, TV on wall). */
  wallMounted?: boolean;
  /** Placed on the site/yard rather than inside rooms. */
  outdoor?: boolean;
}

export type MaterialSurface = 'wall' | 'floor' | 'ceiling' | 'roof' | 'facade';
export type MaterialKind =
  | 'paint' | 'plaster' | 'brick' | 'stone' | 'wood' | 'concrete' | 'marble' | 'granite' | 'tile'
  | 'laminate' | 'parquet' | 'wallpaper' | 'glass' | 'metal' | 'roofing';

export interface MaterialCatalogItem {
  id: string;
  kind: MaterialKind;
  /** Key in the "library" i18n namespace. */
  nameKey: string;
  surfaces: readonly MaterialSurface[];
  /** Base color (#RRGGBB) — also used for swatches before the thumbnail renders. */
  baseColor: string;
  roughness: number;
  metalness: number;
  /** Real size of one texture repeat (m) so UVs in meters map correctly. */
  tileSizeM: number;
}

/** All furniture/equipment models (procedural or licensed, optimized). */
export function getFurnitureCatalog(): readonly FurnitureCatalogItem[] {
  return [];
}

/**
 * Builds a NEW Object3D for a catalog item, origin at footprint center on the floor, facing +Z (plan +y).
 * Caller owns it and must dispose geometries/materials when removing it.
 */
export function createFurnitureObject(id: string, quality: GraphicsQuality): THREE.Object3D {
  const group = new THREE.Group();
  group.name = `furniture:${id}`;
  group.userData = { catalogId: id, quality };
  return group;
}

export function getMaterialCatalog(): readonly MaterialCatalogItem[] {
  return [];
}

/** Creates a NEW material for a catalog id (textures sized by quality). Caller disposes it. */
export function createMaterial(id: string, quality: GraphicsQuality): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: 0xd9d4cc, roughness: 0.9, metalness: 0 });
  m.name = `material:${id}`;
  m.userData = { materialId: id, quality };
  return m;
}

/** Cached square preview (data URL) of a material swatch. */
export function getMaterialThumbnail(id: string): Promise<string> {
  return Promise.reject(new Error(`material thumbnail not available yet: ${id}`));
}

/** Cached square preview (data URL) of a furniture model. */
export function getFurnitureThumbnail(id: string): Promise<string> {
  return Promise.reject(new Error(`furniture thumbnail not available yet: ${id}`));
}
