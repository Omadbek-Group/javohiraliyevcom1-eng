import { convert } from '../../core/units';

export type FieldKey =
  | 'length' | 'width' | 'height' | 'thickness' | 'count' | 'waste' | 'price' | 'area' | 'rate'
  | 'days' | 'workers' | 'distance' | 'trips' | 'opening' | 'pitch' | 'coverage' | 'coats' | 'perimeter' | 'doors';
export type OutKey =
  | 'area' | 'volume' | 'length' | 'count' | 'bags' | 'weight' | 'liters' | 'rolls' | 'sheets'
  | 'sotix' | 'cost' | 'posts' | 'feet' | 'inches' | 'centimeters' | 'millimeters';
/** Symbols are shown as-is; 'pcs' | 'bag' | 'roll' | 'sheet' are translated; 'UZS' is formatted as money. */
export type UnitSym = 'm' | 'm²' | 'm³' | 'mm' | 'cm' | 'ft' | 'in' | 'kg' | 't' | 'L' | '%' | '°' | 'km' | 'm²/L' | 'UZS' | 'UZS/km' | 'UZS/day' | 'pcs' | 'bag' | 'roll' | 'sheet' | 'sotix';
export type CategoryKey = 'walls' | 'mixes' | 'finish' | 'roof' | 'geometry' | 'money' | 'units';

export interface Field { id: FieldKey; def: number; unit: UnitSym }
export interface Out { key: OutKey; value: number; unit: UnitSym }
export interface CalcDef {
  id: string;
  category: CategoryKey;
  inputs: readonly Field[];
  formula: string;
  compute: (v: Readonly<Record<FieldKey, number>>) => Out[];
  /** Output sent to the estimate as a material line (absent = not an estimate material). */
  estimate?: OutKey;
}

const f = (id: FieldKey, def: number, unit: UnitSym): Field => ({ id, def, unit });
const o = (key: OutKey, value: number, unit: UnitSym): Out => ({ key, value, unit });
const L = f('length', 10, 'm');
const W = f('width', 4, 'm');
const H = f('height', 3, 'm');
const OPEN = f('opening', 0, 'm²');
const waste = (d: number) => f('waste', d, '%');
const k = (w: number) => 1 + w / 100;
const net = (v: Record<FieldKey, number>) => Math.max(0, v.length * v.height - v.opening);

// 250×120×65 brick with 10 mm joints: 1 / (0.26 × 0.13 × 0.075) ≈ 394.5 pcs per m³ of masonry.
const BRICKS_PER_M3 = 394.5;
// Dry mix volume factor and 1:2:4 (cement:sand:gravel) proportion for ~M200 concrete.
const DRY = 1.54;
const CEMENT_DENSITY = 1440; // kg/m³ bulk
const BAG_KG = 50;

function block(id: string, a: number, b: number, t: number): CalcDef {
  return {
    id, category: 'walls', estimate: 'count',
    inputs: [L, H, f('thickness', t, 'm'), OPEN, waste(5)],
    formula: `N = (L×H − S) / (${a}×${b}) × (1 + w)`,
    compute: (v) => [o('area', net(v), 'm²'), o('volume', net(v) * v.thickness, 'm³'), o('count', Math.ceil((net(v) / (a * b)) * k(v.waste)), 'pcs')],
  };
}

const mixVolume = (v: Record<FieldKey, number>) => v.length * v.width * v.thickness * k(v.waste);
const MIX_IN = [f('length', 6, 'm'), W, f('thickness', 0.15, 'm'), waste(3)];
const cover = (id: string, w: number): CalcDef => ({
  id, category: 'finish', estimate: 'area',
  inputs: [f('length', 5, 'm'), W, waste(w)],
  formula: 'S = L × W × (1 + w)',
  compute: (v) => [o('area', v.length * v.width * k(v.waste), 'm²')],
});
const WALL_IN = [f('length', 16, 'm'), f('height', 2.7, 'm'), f('opening', 4, 'm²')];
const rect = (id: string, out: 'area' | 'volume', cat: CategoryKey = 'geometry'): CalcDef => ({
  id, category: cat,
  inputs: out === 'area' ? [f('length', 5, 'm'), W] : [f('length', 5, 'm'), W, f('height', 2.8, 'm')],
  formula: out === 'area' ? 'S = L × W' : 'V = L × W × H',
  compute: (v) => [out === 'area' ? o('area', v.length * v.width, 'm²') : o('volume', v.length * v.width * v.height, 'm³')],
});

export const CALCULATORS: readonly CalcDef[] = [
  {
    id: 'brick', category: 'walls', estimate: 'count',
    inputs: [L, H, f('thickness', 0.38, 'm'), OPEN, waste(5)],
    formula: 'N = (L×H − S) × t × 394.5 × (1 + w)',
    compute: (v) => [o('area', net(v), 'm²'), o('volume', net(v) * v.thickness, 'm³'), o('count', Math.ceil(net(v) * v.thickness * BRICKS_PER_M3 * k(v.waste)), 'pcs')],
  },
  block('gasBlock', 0.6, 0.2, 0.3),
  block('foamBlock', 0.6, 0.3, 0.3),
  block('cinderBlock', 0.4, 0.2, 0.2),
  {
    id: 'concrete', category: 'mixes', estimate: 'volume', inputs: MIX_IN,
    formula: 'V = L × W × t × (1 + w)',
    compute: (v) => [o('volume', mixVolume(v), 'm³')],
  },
  {
    id: 'cement', category: 'mixes', estimate: 'bags', inputs: MIX_IN,
    formula: 'C = V × 1.54 / 7 × 1440 kg (1:2:4)',
    compute: (v) => { const kg = (mixVolume(v) * DRY / 7) * CEMENT_DENSITY; return [o('weight', kg, 'kg'), o('bags', Math.ceil(kg / BAG_KG), 'bag')]; },
  },
  {
    id: 'sand', category: 'mixes', estimate: 'volume', inputs: MIX_IN,
    formula: 'Q = V × 1.54 × 2 / 7 (1:2:4)',
    compute: (v) => { const m3 = (mixVolume(v) * DRY * 2) / 7; return [o('volume', m3, 'm³'), o('weight', m3 * 1.6, 't')]; },
  },
  {
    id: 'gravel', category: 'mixes', estimate: 'volume', inputs: MIX_IN,
    formula: 'G = V × 1.54 × 4 / 7 (1:2:4)',
    compute: (v) => { const m3 = (mixVolume(v) * DRY * 4) / 7; return [o('volume', m3, 'm³'), o('weight', m3 * 1.5, 't')]; },
  },
  {
    id: 'foundation', category: 'mixes', estimate: 'volume',
    inputs: [f('length', 40, 'm'), f('width', 0.4, 'm'), f('height', 0.8, 'm'), waste(3)],
    formula: 'V = P × b × h × (1 + w)',
    compute: (v) => [o('volume', v.length * v.width * v.height * k(v.waste), 'm³')],
  },
  { ...cover('tile', 10), formula: 'S = L × W × (1 + w)' },
  cover('laminate', 7),
  cover('parquet', 7),
  cover('linoleum', 5),
  {
    id: 'paint', category: 'finish', estimate: 'liters',
    inputs: [...WALL_IN, f('coats', 2, 'pcs'), f('coverage', 10, 'm²/L')],
    formula: 'Q = (P×H − S) × n / c',
    compute: (v) => [o('area', net(v), 'm²'), o('liters', (net(v) * v.coats) / v.coverage, 'L')],
  },
  {
    id: 'wallpaper', category: 'finish', estimate: 'rolls',
    inputs: WALL_IN.slice(0, 2),
    formula: 'N = ⌈⌈P / 0.53⌉ / ⌊10 / (H + 0.1)⌋⌉ (0.53 × 10 m)',
    compute: (v) => {
      const perRoll = Math.floor(10 / (v.height + 0.1));
      const strips = Math.ceil(v.length / 0.53);
      return [o('rolls', perRoll > 0 ? Math.ceil(strips / perRoll) : NaN, 'roll')];
    },
  },
  {
    id: 'drywall', category: 'finish', estimate: 'sheets',
    inputs: [...WALL_IN, waste(10)],
    formula: 'N = (L×H − S) / 3 × (1 + w) (1.2 × 2.5 m)',
    compute: (v) => [o('area', net(v), 'm²'), o('sheets', Math.ceil((net(v) / 3) * k(v.waste)), 'sheet')],
  },
  {
    id: 'plaster', category: 'finish', estimate: 'bags',
    inputs: [...WALL_IN, f('thickness', 20, 'mm')],
    formula: 'M = (L×H − S) × t × 0.85 kg; N = M / 30 kg',
    compute: (v) => { const kg = net(v) * v.thickness * 0.85; return [o('weight', kg, 'kg'), o('bags', Math.ceil(kg / 30), 'bag')]; },
  },
  {
    // ready-mixed cement-sand plaster (M150 class): ~1.7 kg per m² per mm, sold in 25 kg bags
    id: 'plasterCement', category: 'finish', estimate: 'bags',
    inputs: [...WALL_IN, f('thickness', 20, 'mm')],
    formula: 'M = (L×H − S) × t × 1.7 kg; N = M / 25 kg',
    compute: (v) => { const kg = net(v) * v.thickness * 1.7; return [o('weight', kg, 'kg'), o('bags', Math.ceil(kg / 25), 'bag')]; },
  },
  {
    id: 'putty', category: 'finish', estimate: 'weight',
    inputs: [...WALL_IN, f('thickness', 1, 'mm')],
    formula: 'M = (L×H − S) × t × 1.2 kg',
    compute: (v) => [o('weight', net(v) * v.thickness * 1.2, 'kg')],
  },
  {
    id: 'baseboard', category: 'finish', estimate: 'count',
    inputs: [f('perimeter', 16, 'm'), f('doors', 0.9, 'm'), waste(5)],
    formula: 'N = (P − d) × (1 + w) / 2.5',
    compute: (v) => { const len = Math.max(0, v.perimeter - v.doors); return [o('length', len, 'm'), o('count', Math.ceil((len * k(v.waste)) / 2.5), 'pcs')]; },
  },
  {
    id: 'roofing', category: 'roof', estimate: 'area',
    inputs: [L, f('width', 8, 'm'), f('pitch', 30, '°'), waste(10)],
    formula: 'S = L × W / cos(α) × (1 + w)',
    compute: (v) => [o('area', ((v.length * v.width) / Math.cos((v.pitch * Math.PI) / 180)) * k(v.waste), 'm²')],
  },
  {
    id: 'insulation', category: 'roof', estimate: 'volume',
    inputs: [f('area', 100, 'm²'), f('thickness', 0.1, 'm'), waste(5)],
    formula: 'V = S × t × (1 + w)',
    compute: (v) => [o('volume', v.area * v.thickness * k(v.waste), 'm³')],
  },
  {
    id: 'wallArea', category: 'geometry', inputs: [L, H, OPEN],
    formula: 'S = L × H − S₀',
    compute: (v) => [o('area', net(v), 'm²')],
  },
  rect('floorArea', 'area'),
  rect('ceilingArea', 'area'),
  rect('roomVolume', 'volume'),
  { ...rect('landArea', 'area'), compute: (v) => [o('area', v.length * v.width, 'm²'), o('sotix', (v.length * v.width) / 100, 'sotix')] },
  {
    id: 'fence', category: 'geometry', inputs: [f('length', 50, 'm'), f('height', 2, 'm')],
    formula: 'S = L × H; n = ⌈L / 2.5⌉ + 1',
    compute: (v) => [o('area', v.length * v.height, 'm²'), o('posts', Math.ceil(v.length / 2.5) + 1, 'pcs')],
  },
  {
    id: 'pipe', category: 'geometry', estimate: 'length',
    inputs: [L, f('count', 1, 'pcs'), waste(10)],
    formula: 'L = l × n × (1 + w)',
    compute: (v) => [o('length', v.length * v.count * k(v.waste), 'm')],
  },
  rect('squareMeter', 'area'),
  rect('cubicMeter', 'volume'),
  {
    id: 'perimeter', category: 'geometry', inputs: [f('length', 5, 'm'), W],
    formula: 'P = 2 × (L + W)',
    compute: (v) => [o('length', 2 * (v.length + v.width), 'm')],
  },
  {
    id: 'materialCost', category: 'money', inputs: [f('count', 100, 'pcs'), f('price', 1000, 'UZS')],
    formula: 'C = n × p',
    compute: (v) => [o('cost', v.count * v.price, 'UZS')],
  },
  {
    id: 'labor', category: 'money', inputs: [f('rate', 200000, 'UZS/day'), f('days', 10, 'pcs'), f('workers', 2, 'pcs')],
    formula: 'C = r × d × n',
    compute: (v) => [o('cost', v.rate * v.days * v.workers, 'UZS')],
  },
  {
    id: 'transport', category: 'money', inputs: [f('distance', 20, 'km'), f('rate', 5000, 'UZS/km'), f('trips', 2, 'pcs')],
    formula: 'C = d × r × n',
    compute: (v) => [o('cost', v.distance * v.rate * v.trips, 'UZS')],
  },
  {
    id: 'converter', category: 'units', inputs: [f('length', 1, 'm')],
    formula: '1 m = 3.2808 ft = 39.37 in',
    compute: (v) => [
      o('feet', convert(v.length, 'm', 'ft'), 'ft'), o('inches', convert(v.length, 'm', 'in'), 'in'),
      o('centimeters', convert(v.length, 'm', 'cm'), 'cm'), o('millimeters', convert(v.length, 'm', 'mm'), 'mm'),
    ],
  },
];

export const findCalculator = (id: string): CalcDef | undefined => CALCULATORS.find((c) => c.id === id);

/** Fields that must be strictly positive (a zero dimension makes the result meaningless). */
const POSITIVE: ReadonlySet<FieldKey> = new Set(['length', 'width', 'height', 'thickness', 'area', 'coverage', 'distance', 'perimeter']);

/** Parses raw text inputs; returns the invalid field ids when any value is unusable. */
export function parseInputs(def: CalcDef, raw: Readonly<Record<string, string | undefined>>):
  { ok: true; values: Record<FieldKey, number> } | { ok: false; invalid: FieldKey[] } {
  const values = {} as Record<FieldKey, number>;
  const invalid: FieldKey[] = [];
  for (const field of def.inputs) {
    const text = raw[field.id];
    const n = text === undefined || text === '' ? field.def : Number(text.replace(',', '.'));
    const bad = !Number.isFinite(n) || n < 0 || (POSITIVE.has(field.id) && n === 0)
      || (field.id === 'waste' && n > 100) || (field.id === 'pitch' && n >= 80);
    if (bad) invalid.push(field.id);
    values[field.id] = n;
  }
  return invalid.length ? { ok: false, invalid } : { ok: true, values };
}

/** Runs a calculator; null when the formula yields no finite result for these inputs. */
export function runCalculator(def: CalcDef, values: Readonly<Record<FieldKey, number>>): Out[] | null {
  const outs = def.compute(values);
  return outs.every((x) => Number.isFinite(x.value)) ? outs : null;
}
