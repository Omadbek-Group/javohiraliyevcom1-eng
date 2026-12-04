import type { UnitSystem } from './settings';

/** All internal values are SI: meters, m², m³, kg. Convert only at the UI edge. */
export type LengthUnit = 'mm' | 'cm' | 'm' | 'km' | 'in' | 'ft' | 'yd' | 'mi';
export type AreaUnit = 'cm2' | 'm2' | 'ha' | 'sotix' | 'ft2' | 'yd2' | 'acre';
export type VolumeUnit = 'cm3' | 'l' | 'm3' | 'ft3' | 'yd3' | 'gal';
export type MassUnit = 'g' | 'kg' | 't' | 'lb';
export type Quantity = 'length' | 'area' | 'volume' | 'mass';
export type AnyUnit = LengthUnit | AreaUnit | VolumeUnit | MassUnit;

/** Factor = how many base SI units one unit equals. */
export const LENGTH_TO_M: Readonly<Record<LengthUnit, number>> = {
  mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344,
};
export const AREA_TO_M2: Readonly<Record<AreaUnit, number>> = {
  cm2: 0.0001, m2: 1, ha: 10_000, sotix: 100, ft2: 0.09290304, yd2: 0.83612736, acre: 4046.8564224,
};
export const VOLUME_TO_M3: Readonly<Record<VolumeUnit, number>> = {
  cm3: 0.000001, l: 0.001, m3: 1, ft3: 0.028316846592, yd3: 0.764554857984, gal: 0.003785411784,
};
export const MASS_TO_KG: Readonly<Record<MassUnit, number>> = { g: 0.001, kg: 1, t: 1000, lb: 0.45359237 };

const TABLES: Readonly<Record<Quantity, Readonly<Record<string, number>>>> = {
  length: LENGTH_TO_M,
  area: AREA_TO_M2,
  volume: VOLUME_TO_M3,
  mass: MASS_TO_KG,
};

export const UNITS_BY_QUANTITY: Readonly<Record<Quantity, readonly AnyUnit[]>> = {
  length: Object.keys(LENGTH_TO_M) as LengthUnit[],
  area: Object.keys(AREA_TO_M2) as AreaUnit[],
  volume: Object.keys(VOLUME_TO_M3) as VolumeUnit[],
  mass: Object.keys(MASS_TO_KG) as MassUnit[],
};

export function quantityOf(unit: AnyUnit): Quantity {
  for (const q of Object.keys(TABLES) as Quantity[]) if (unit in TABLES[q]) return q;
  throw new Error(`Unknown unit: ${unit}`);
}

/**
 * Converts between units of the SAME quantity. Throws on mismatched quantities
 * (e.g. m → m²) so "wrong unit" bugs surface instead of producing nonsense.
 */
export function convert(value: number, from: AnyUnit, to: AnyUnit): number {
  const q = quantityOf(from);
  if (quantityOf(to) !== q) throw new Error(`Cannot convert ${from} to ${to}`);
  const table = TABLES[q];
  return (value * (table[from] as number)) / (table[to] as number);
}

/** Preferred display unit for a quantity in the user's unit system. */
export function displayUnit(q: Quantity, system: UnitSystem): AnyUnit {
  if (system === 'imperial') return ({ length: 'ft', area: 'ft2', volume: 'ft3', mass: 'lb' } as const)[q];
  return ({ length: 'm', area: 'm2', volume: 'm3', mass: 'kg' } as const)[q];
}

/** SI base value → value in the user's display unit. */
export const toDisplay = (si: number, q: Quantity, system: UnitSystem): number =>
  convert(si, ({ length: 'm', area: 'm2', volume: 'm3', mass: 'kg' } as const)[q], displayUnit(q, system));

/** Display-unit value typed by the user → SI base value. */
export const fromDisplay = (v: number, q: Quantity, system: UnitSystem): number =>
  convert(v, displayUnit(q, system), ({ length: 'm', area: 'm2', volume: 'm3', mass: 'kg' } as const)[q]);
