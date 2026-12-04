import {
  boundingBox,
  openingArea,
  polygonArea,
  polygonPerimeter,
  wallGrossArea,
  wallLength,
  wallNetArea,
} from '../../core/geometry';
import type { Floor, HouseModel, Vec2 } from '../../core/model';

/**
 * PUBLIC CONTRACT: quantity takeoff from a HouseModel's real geometry (no three.js, pure & testable).
 * Recompute whenever the model changes. When data is missing the value is null and the reason is
 * listed in `missingParams` so the UI can ASK the user instead of guessing.
 */

export interface BrickSize {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  jointMm: number;
}

export type QuantityPriceKey = 'brick' | 'floorCovering' | 'paint' | 'roofing';

export interface QuantityParams {
  /** Masonry unit used for walls; null/undefined → bricks not computed. */
  brick?: BrickSize | null;
  /** Extra stock for cutting/breakage, percent (e.g. 5). */
  wastePct: number;
  /** Paint coverage (m² per liter per coat) and number of coats; null → paint not computed. */
  paint?: { coverageM2PerL: number; coats: number } | null;
  /** Prices in UZS per unit: brick (pcs), floorCovering (m²), paint (L), roofing (m²). */
  prices?: Partial<Record<QuantityPriceKey, number>>;
}

export type MissingParam = 'walls' | 'rooms' | 'roof' | 'brickSize' | 'paint' | `price.${QuantityPriceKey}`;

export interface CostLine {
  key: QuantityPriceKey;
  quantity: number;
  /** common i18n unit key */
  unit: 'pcs' | 'm2' | 'l';
  unitPrice: number;
  total: number;
}

export interface QuantityReport {
  /** One face of every wall: Σ length × height (m²). */
  wallsGrossArea: number;
  wallsNetArea: number;
  openingsArea: number;
  doorsCount: number;
  windowsCount: number;
  /** Masonry volume net of openings (m³). */
  wallsVolume: number;
  exteriorWallLength: number;
  bricks: number | null;
  floorArea: number;
  ceilingArea: number;
  /** Interior wall surface to paint (room perimeters × height − openings) (m²). */
  paintArea: number;
  paintLiters: number | null;
  roofArea: number | null;
  costs: CostLine[];
  totalCost: number | null;
  missingParams: MissingParam[];
}

const floorOf = (house: HouseModel, id: string): Floor | undefined => house.floors.find((f) => f.id === id);

/** Bricks per m³ of masonry including mortar joints. */
export function bricksPerCubicMeter(b: BrickSize): number | null {
  const l = (b.lengthMm + b.jointMm) / 1000;
  const w = (b.widthMm + b.jointMm) / 1000;
  const h = (b.heightMm + b.jointMm) / 1000;
  if (!(l > 0 && w > 0 && h > 0) || b.lengthMm <= 0 || b.widthMm <= 0 || b.heightMm <= 0 || b.jointMm < 0) return null;
  return 1 / (l * w * h);
}

/** Roof surface: plan footprint of the top floor (+overhang) divided by cos(pitch). */
function roofArea(house: HouseModel): number | null {
  if (!house.roof || !house.floors.length) return null;
  const top = [...house.floors].sort((a, b) => b.level - a.level)[0] as Floor;
  const pts: Vec2[] = house.walls.filter((w) => w.floorId === top.id).flatMap((w) => [w.start, w.end]);
  const bb = boundingBox(pts);
  if (!bb) return null;
  const o = Math.max(0, house.roof.overhang);
  const plan = (bb.maxX - bb.minX + 2 * o) * (bb.maxY - bb.minY + 2 * o);
  const pitch = house.roof.type === 'flat' ? 0 : (Math.min(75, Math.max(0, house.roof.pitchDeg)) * Math.PI) / 180;
  return plan / Math.cos(pitch);
}

export function computeQuantities(house: HouseModel, params: QuantityParams): QuantityReport {
  const missing: MissingParam[] = [];
  const waste = 1 + Math.max(0, Number.isFinite(params.wastePct) ? params.wastePct : 0) / 100;

  let gross = 0;
  let net = 0;
  let volume = 0;
  let exteriorLength = 0;
  for (const w of house.walls) {
    const f = floorOf(house, w.floorId);
    if (!f) continue;
    gross += wallGrossArea(w, f);
    const n = wallNetArea(w, f, house.openings);
    net += n;
    volume += n * w.thickness;
    if (w.kind === 'exterior') exteriorLength += wallLength(w);
  }
  if (!house.walls.length) missing.push('walls');
  const openingsArea = house.openings.reduce((s, o) => s + openingArea(o), 0);

  let floorArea = 0;
  let paintArea = 0;
  for (const r of house.rooms) {
    const a = polygonArea(r.polygon);
    floorArea += a;
    const f = floorOf(house, r.floorId);
    if (f) paintArea += polygonPerimeter(r.polygon) * f.height;
  }
  paintArea = Math.max(0, paintArea - openingsArea);
  if (!house.rooms.length) missing.push('rooms');

  let bricks: number | null = null;
  if (params.brick) {
    const perM3 = bricksPerCubicMeter(params.brick);
    bricks = perM3 === null ? null : Math.ceil(volume * perM3 * waste);
  }
  if (bricks === null) missing.push('brickSize');

  let paintLiters: number | null = null;
  if (params.paint && params.paint.coverageM2PerL > 0 && params.paint.coats > 0) {
    paintLiters = (paintArea * params.paint.coats * waste) / params.paint.coverageM2PerL;
  } else missing.push('paint');

  const roof = roofArea(house);
  if (roof === null) missing.push('roof');

  const quantities: Record<QuantityPriceKey, { q: number | null; unit: CostLine['unit'] }> = {
    brick: { q: bricks, unit: 'pcs' },
    floorCovering: { q: house.rooms.length ? floorArea * waste : null, unit: 'm2' },
    paint: { q: paintLiters, unit: 'l' },
    roofing: { q: roof === null ? null : roof * waste, unit: 'm2' },
  };
  const costs: CostLine[] = [];
  for (const key of Object.keys(quantities) as QuantityPriceKey[]) {
    const { q, unit } = quantities[key];
    if (q === null) continue;
    const price = params.prices?.[key];
    if (price === undefined || !Number.isFinite(price) || price < 0) {
      missing.push(`price.${key}`);
      continue;
    }
    costs.push({ key, quantity: q, unit, unitPrice: price, total: q * price });
  }

  return {
    wallsGrossArea: gross,
    wallsNetArea: net,
    openingsArea,
    doorsCount: house.openings.filter((o) => o.kind === 'door').length,
    windowsCount: house.openings.filter((o) => o.kind === 'window').length,
    wallsVolume: volume,
    exteriorWallLength: exteriorLength,
    bricks,
    floorArea,
    ceilingArea: floorArea,
    paintArea,
    paintLiters,
    roofArea: roof,
    costs,
    totalCost: costs.length ? costs.reduce((s, c) => s + c.total, 0) : null,
    missingParams: missing,
  };
}
