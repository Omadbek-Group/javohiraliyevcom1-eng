import type { Pattern } from '../textures/patterns';
import type { MaterialCatalogItem, MaterialKind, MaterialSurface } from '../types';

/** Catalog entry + its procedural recipe (internal; the public item omits `pattern`). */
export interface MaterialDef extends MaterialCatalogItem {
  pattern: Pattern;
}

const camel = (id: string): string => id.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

interface Spec {
  surfaces: readonly MaterialSurface[];
  color: string;
  rough: number;
  metal?: number;
  tile: number;
  pattern: Pattern;
  opacity?: number;
}

function def(id: string, kind: MaterialKind, s: Spec): MaterialDef {
  return {
    id,
    kind,
    nameKey: `materials.${camel(id)}`,
    surfaces: s.surfaces,
    baseColor: s.color,
    roughness: s.rough,
    metalness: s.metal ?? 0,
    tileSizeM: s.tile,
    pattern: s.pattern,
    ...(s.opacity != null ? { opacity: s.opacity } : {}),
  };
}

const INTERIOR: readonly MaterialSurface[] = ['wall', 'ceiling', 'facade'];
const MASONRY: readonly MaterialSurface[] = ['wall', 'facade'];
const FLOORING: readonly MaterialSurface[] = ['floor'];
const WALLPAPER: readonly MaterialSurface[] = ['wall'];
const ROOF: readonly MaterialSurface[] = ['roof'];
const GROUND: readonly MaterialSurface[] = ['ground'];

const paint = (id: string, color: string): MaterialDef =>
  def(id, 'paint', { surfaces: INTERIOR, color, rough: 0.9, tile: 1, pattern: { type: 'paint' } });

/**
 * Data-driven material catalog. Add a material = add one `def(...)` line + its name in i18n (uz/ru/en)
 * under `materials.<camelCaseId>`. Ids are stored in user projects — never rename or remove one.
 */
export const MATERIAL_DEFS: readonly MaterialDef[] = [
  paint('paint-white', '#F4F2EE'),
  paint('paint-beige', '#E8D9C0'),
  paint('paint-warm-grey', '#CFC9C1'),
  paint('paint-sage', '#A9B8A0'),
  paint('paint-sky', '#B9CFE0'),
  paint('paint-terracotta', '#C9785A'),
  paint('paint-navy', '#2E4260'),
  paint('paint-graphite', '#4A4D52'),
  def('plaster-white', 'plaster', { surfaces: INTERIOR, color: '#EDEBE6', rough: 0.95, tile: 1.5, pattern: { type: 'plaster' } }),
  def('plaster-decorative', 'plaster', { surfaces: MASONRY, color: '#E4DCCD', rough: 0.95, tile: 1, pattern: { type: 'plaster', amp: 0.13 } }),
  def('facade-sand', 'plaster', { surfaces: ['facade'], color: '#D8C6A4', rough: 0.95, tile: 1.5, pattern: { type: 'plaster', amp: 0.09 } }),
  def('facade-grey', 'plaster', { surfaces: ['facade'], color: '#B9B6B0', rough: 0.95, tile: 1.5, pattern: { type: 'plaster', amp: 0.09 } }),
  def('brick-red', 'brick', { surfaces: MASONRY, color: '#A4513A', rough: 0.88, tile: 0.52, pattern: { type: 'brick', mortar: '#CFC8BC' } }),
  def('brick-yellow', 'brick', { surfaces: MASONRY, color: '#D4B07A', rough: 0.88, tile: 0.52, pattern: { type: 'brick', mortar: '#B8AE9F' } }),
  def('brick-white', 'brick', { surfaces: MASONRY, color: '#E9E4DA', rough: 0.88, tile: 0.52, pattern: { type: 'brick', mortar: '#B9B4AC' } }),
  def('stone-paving', 'stone', { surfaces: ['ground', 'floor'], color: '#9C978F', rough: 0.88, tile: 1.2, pattern: { type: 'paving', joint: '#6E6A63', cells: 6 } }),
  def('stone-flagstone', 'stone', { surfaces: ['ground', 'facade', 'floor'], color: '#B5A58C', rough: 0.9, tile: 1.6, pattern: { type: 'paving', joint: '#7D7466', cells: 4 } }),
  def('stone-cobble', 'stone', { surfaces: GROUND, color: '#7E7A74', rough: 0.9, tile: 1, pattern: { type: 'paving', joint: '#59554F', cells: 10 } }),
  def('wood-oak', 'wood', { surfaces: ['wall', 'floor', 'ceiling', 'facade'], color: '#B98A5A', rough: 0.6, tile: 1, pattern: { type: 'planks', rows: 4, joints: 0, dark: '#7A5230' } }),
  def('wood-walnut', 'wood', { surfaces: ['wall', 'floor', 'ceiling'], color: '#6B4429', rough: 0.55, tile: 1, pattern: { type: 'planks', rows: 4, joints: 0, dark: '#3A2414' } }),
  def('wood-pine', 'wood', { surfaces: ['wall', 'ceiling', 'facade'], color: '#D6B184', rough: 0.65, tile: 1, pattern: { type: 'planks', rows: 5, joints: 0, dark: '#A5784A' } }),
  def('wood-deck', 'wood', { surfaces: ['ground', 'floor', 'facade'], color: '#8E6440', rough: 0.75, tile: 1.2, pattern: { type: 'planks', rows: 6, joints: 1, dark: '#5A3B22' } }),
  def('concrete-smooth', 'concrete', { surfaces: ['wall', 'floor', 'ceiling', 'facade', 'ground'], color: '#B8B5AF', rough: 0.85, tile: 2, pattern: { type: 'concrete' } }),
  def('concrete-raw', 'concrete', { surfaces: ['wall', 'facade', 'ground'], color: '#9E9B94', rough: 0.95, tile: 2, pattern: { type: 'concrete' } }),
  def('marble-carrara', 'marble', { surfaces: ['floor', 'wall'], color: '#EDEDEA', rough: 0.15, tile: 1.2, pattern: { type: 'marble', vein: '#8F949A' } }),
  def('marble-black', 'marble', { surfaces: ['floor', 'wall'], color: '#22262B', rough: 0.15, tile: 1.2, pattern: { type: 'marble', vein: '#D9D6CF' } }),
  def('marble-cream', 'marble', { surfaces: ['floor', 'wall'], color: '#E6D8BE', rough: 0.18, tile: 1.2, pattern: { type: 'marble', vein: '#B8956A' } }),
  def('granite-grey', 'granite', { surfaces: ['floor', 'wall', 'facade', 'ground'], color: '#8E8F91', rough: 0.3, tile: 0.8, pattern: { type: 'granite', specks: ['#2C2D30', '#D8D8D6', '#5D5F63'] } }),
  def('granite-red', 'granite', { surfaces: ['floor', 'wall', 'facade'], color: '#9A5446', rough: 0.3, tile: 0.8, pattern: { type: 'granite', specks: ['#2A1F1C', '#D9C3B5', '#6B3328'] } }),
  def('granite-black', 'granite', { surfaces: ['floor', 'wall', 'facade'], color: '#2E3033', rough: 0.25, tile: 0.8, pattern: { type: 'granite', specks: ['#6B6E73', '#BFC2C6', '#121314'] } }),
  def('tile-white', 'tile', { surfaces: ['wall', 'floor'], color: '#F2F1EE', rough: 0.3, tile: 0.6, pattern: { type: 'tile', n: 4, grout: '#CFCBC4' } }),
  def('tile-grey-large', 'tile', { surfaces: FLOORING, color: '#A8A6A2', rough: 0.35, tile: 1.2, pattern: { type: 'tile', n: 2, grout: '#8E8B86' } }),
  def('tile-mosaic-blue', 'tile', { surfaces: ['wall', 'floor'], color: '#2E7DA6', rough: 0.25, tile: 0.3, pattern: { type: 'tile', n: 12, grout: '#E6E4DF', colors: ['#1F6E96', '#3B92BD', '#7DBFD8', '#2A5F86'] } }),
  def('tile-terracotta', 'tile', { surfaces: ['floor', 'ground'], color: '#B8684A', rough: 0.7, tile: 0.9, pattern: { type: 'tile', n: 3, grout: '#D9CFC2' } }),
  def('laminate-oak', 'laminate', { surfaces: FLOORING, color: '#C49A6C', rough: 0.5, tile: 1.2, pattern: { type: 'planks', rows: 6, joints: 2, dark: '#8C6239' } }),
  def('laminate-grey', 'laminate', { surfaces: FLOORING, color: '#A39C93', rough: 0.5, tile: 1.2, pattern: { type: 'planks', rows: 6, joints: 2, dark: '#6E675E' } }),
  def('laminate-walnut', 'laminate', { surfaces: FLOORING, color: '#7A5234', rough: 0.5, tile: 1.2, pattern: { type: 'planks', rows: 6, joints: 2, dark: '#4A2E1A' } }),
  def('parquet-oak', 'parquet', { surfaces: FLOORING, color: '#B88555', rough: 0.45, tile: 0.8, pattern: { type: 'parquet', dark: '#7D5530' } }),
  def('wallpaper-stripes', 'wallpaper', { surfaces: WALLPAPER, color: '#EDE6DA', rough: 0.8, tile: 0.53, pattern: { type: 'stripes', second: '#D9CBB3', count: 8 } }),
  def('wallpaper-lattice', 'wallpaper', { surfaces: WALLPAPER, color: '#E9ECEF', rough: 0.8, tile: 0.53, pattern: { type: 'lattice', second: '#9BAAB8', count: 6 } }),
  def('wallpaper-rings', 'wallpaper', { surfaces: WALLPAPER, color: '#F1ECE4', rough: 0.8, tile: 0.53, pattern: { type: 'rings', second: '#C9A76E', count: 8 } }),
  def('wallpaper-linen', 'wallpaper', { surfaces: WALLPAPER, color: '#DCD3C5', rough: 0.9, tile: 0.5, pattern: { type: 'linen' } }),
  def('glass-clear', 'glass', { surfaces: MASONRY, color: '#DDEFF5', rough: 0.05, tile: 1, pattern: { type: 'none' }, opacity: 0.25 }),
  def('glass-frosted', 'glass', { surfaces: MASONRY, color: '#E8F0F2', rough: 0.5, tile: 1, pattern: { type: 'none' }, opacity: 0.6 }),
  def('glass-tinted', 'glass', { surfaces: MASONRY, color: '#4C6B78', rough: 0.05, tile: 1, pattern: { type: 'none' }, opacity: 0.45 }),
  def('metal-steel', 'metal', { surfaces: ['wall', 'facade', 'roof'], color: '#A9ADB2', rough: 0.35, metal: 0.9, tile: 1, pattern: { type: 'brushed' } }),
  def('metal-black', 'metal', { surfaces: ['wall', 'facade'], color: '#2B2D30', rough: 0.4, metal: 0.7, tile: 1, pattern: { type: 'brushed' } }),
  def('metal-copper', 'metal', { surfaces: ['wall', 'facade', 'roof'], color: '#B87333', rough: 0.35, metal: 0.9, tile: 1, pattern: { type: 'brushed' } }),
  def('roof-metal-red', 'roofing', { surfaces: ROOF, color: '#8E2F28', rough: 0.45, metal: 0.5, tile: 2, pattern: { type: 'seam', ribs: 4 } }),
  def('roof-metal-grey', 'roofing', { surfaces: ROOF, color: '#5E6670', rough: 0.45, metal: 0.5, tile: 2, pattern: { type: 'seam', ribs: 4 } }),
  def('roof-shingle', 'roofing', { surfaces: ROOF, color: '#4D4A48', rough: 0.95, tile: 1, pattern: { type: 'shingle', rows: 6, cols: 3 } }),
  def('roof-shingle-brown', 'roofing', { surfaces: ROOF, color: '#6E4B36', rough: 0.95, tile: 1, pattern: { type: 'shingle', rows: 6, cols: 3 } }),
  def('roof-clay', 'roofing', { surfaces: ROOF, color: '#B5583A', rough: 0.75, tile: 1, pattern: { type: 'clayTile', rows: 4, cols: 4 } }),
  def('grass-lawn', 'grass', { surfaces: GROUND, color: '#5E9A3A', rough: 0.95, tile: 2, pattern: { type: 'grass', dark: '#2F5E1E' } }),
  def('grass-meadow', 'grass', { surfaces: GROUND, color: '#7FA04A', rough: 0.95, tile: 2, pattern: { type: 'grass', dark: '#46632A' } }),
  def('water-pool', 'water', { surfaces: GROUND, color: '#4FB3CF', rough: 0.05, tile: 3, pattern: { type: 'water', deep: '#1B6F8F' }, opacity: 0.85 }),
  def('water-pond', 'water', { surfaces: GROUND, color: '#4A8A86', rough: 0.08, tile: 3, pattern: { type: 'water', deep: '#1F4F4C' }, opacity: 0.9 }),
];

const BY_ID = new Map(MATERIAL_DEFS.map((m) => [m.id, m]));

export const findMaterialDef = (id: string): MaterialDef | undefined => BY_ID.get(id);

/** Public view without the internal recipe. */
export const MATERIAL_CATALOG: readonly MaterialCatalogItem[] = MATERIAL_DEFS.map(({ pattern: _pattern, ...item }) => item);
