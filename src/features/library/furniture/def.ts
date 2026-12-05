import type { IconName } from '../../../core/icons';
import type { FurnitureCatalogItem, FurnitureCategory } from '../types';
import type { Kit } from './kit';

/** Catalog item + its procedural builder (internal). */
export interface FurnitureDef extends FurnitureCatalogItem {
  build: (k: Kit) => void;
}

const camel = (id: string): string => id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

type Extra = Pick<FurnitureCatalogItem, 'wallMounted' | 'outdoor' | 'mountHeight' | 'ceilingMounted'>;

/** Declares one catalog item. `size` = [w (x), d (z, plan y), h (up)] in meters — tests check the model matches it. */
export function item(
  id: string,
  category: FurnitureCategory,
  icon: IconName,
  size: readonly [number, number, number],
  build: (k: Kit) => void,
  extra: Extra = {},
): FurnitureDef {
  return { id, category, icon, nameKey: `furniture.${camel(id)}`, size: { w: size[0], d: size[1], h: size[2] }, build, ...extra };
}

/** Four legs at the corners of a w × d rectangle (inset `inset`), as cylinders or square posts. */
export function legs(
  k: Kit,
  finish: Parameters<Kit['box']>[0],
  w: number,
  d: number,
  h: number,
  opts: { inset?: number; r?: number; square?: boolean; y?: number; taper?: number } = {},
): void {
  const inset = opts.inset ?? 0.05;
  const r = opts.r ?? 0.02;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const at = { x: sx * (w / 2 - inset), y: opts.y ?? 0, z: sz * (d / 2 - inset) };
      if (opts.square) k.box(finish, r * 2, h, r * 2, at);
      else k.cyl(finish, r, r * (opts.taper ?? 1), h, at, Math.max(6, k.seg / 2));
    }
  }
}
