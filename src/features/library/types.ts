import type { IconName } from '../../core/icons';

/** Public catalog types (re-exported by api.ts — that file is the only import point for other features). */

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
  /** Recommended elevation of the object's base above the floor (m), e.g. wall AC 2.0, wall cabinet 1.45. */
  mountHeight?: number;
  /** Hangs from the ceiling: base elevation = floor height minus item height (pendant / flush lights). */
  ceilingMounted?: boolean;
}

export type MaterialSurface = 'wall' | 'floor' | 'ceiling' | 'roof' | 'facade' | 'ground';
export type MaterialKind =
  | 'paint' | 'plaster' | 'brick' | 'stone' | 'wood' | 'concrete' | 'marble' | 'granite' | 'tile'
  | 'laminate' | 'parquet' | 'wallpaper' | 'glass' | 'metal' | 'roofing' | 'grass' | 'water';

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
  /** < 1 for glass / water. */
  opacity?: number;
}
