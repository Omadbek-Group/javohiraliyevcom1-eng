import type { MaterialCategory } from '../../core/db';

export interface MaterialType { id: string; category: MaterialCategory; nameKey: string; sizes: readonly string[] }

/** Types only: deliberately no preset prices or sellers. */
export const MATERIAL_TYPES: readonly MaterialType[] = ([
  ['brick','brick','brick',['250×120×65 mm']], ['block','block','block',['600×300×200 mm']], ['cement','cement','cement',['25 kg','50 kg']],
  ['sand','sand','sand',['m³','kg']], ['gravel','gravel','gravel',['m³','kg']], ['rebar','rebar','rebar',['6 mm','8 mm','12 mm']],
  ['tile','tile','tile',['300×300 mm','600×600 mm']], ['laminate','laminate','laminate',['8 mm']], ['paint','paint','paint',['2.5 L','10 L']],
  ['wallpaper','wallpaper','wallpaper',['roll']], ['drywall','drywall','drywall',['1200×2500 mm']], ['roofing','roofing','roofing',['sheet','m²']],
  ['insulation','insulation','insulation',['50 mm','100 mm']], ['plumbing','plumbing','plumbing',['piece']], ['electrical','electrical','electrical',['piece']],
] as [string, MaterialCategory, string, string[]][]).map(([id, category, nameKey, sizes]) => ({ id, category, nameKey, sizes }));

export const materialType = (id: string): MaterialType | undefined => MATERIAL_TYPES.find((x) => x.id === id);
