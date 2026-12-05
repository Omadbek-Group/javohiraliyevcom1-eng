import { boundingBox, openingArea, polygonArea, polygonPerimeter, wallGrossArea, wallLength, wallNetArea } from '../../core/geometry';
import type { Floor, HouseModel, Opening, Roof, Vec2, Wall } from '../../core/model';
import { bricksPerCubicMeter, isValidBrick, mortarPerCubicMeter, wasteFactor, type BrickSize } from './masonry';

/**
 * PUBLIC CONTRACT: quantity takeoff from a HouseModel's real geometry (pure, no three.js).
 * Recompute whenever the model changes. Values that cannot be derived are null and the reason is
 * listed in `missingParams` so the UI can ASK the user instead of guessing.
 *
 * Conventions: wall areas use the centerline length × wall height (one face); paint area is the room
 * side of the walls (room perimeters × floor height − openings, interior openings counted on both sides);
 * the roof area is the outer wall footprint (+ overhang) divided by cos(pitch), exact for roofs whose
 * planes share one pitch (flat, shed, gable, hip) and an approximation for mansard roofs.
 */

export { bricksPerCubicMeter, mortarPerCubicMeter, type BrickSize } from './masonry';

export type QuantityPriceKey = 'brick' | 'mortar' | 'floorCovering' | 'paint' | 'roofing' | 'foundation';
export const QUANTITY_PRICE_KEYS: readonly QuantityPriceKey[] = ['brick', 'mortar', 'floorCovering', 'paint', 'roofing', 'foundation'];

export interface QuantityParams {
  /** Masonry unit used for walls; null/undefined → bricks and mortar are not computed. */
  brick?: BrickSize | null;
  /** Reserve for cutting/breakage, percent (e.g. 5). Applies to masonry, mortar, paint and roofing. */
  wastePct: number;
  /** Separate reserve for floor covering (cutting losses are usually higher); defaults to wastePct. */
  floorWastePct?: number;
  /** Paint coverage (m² per liter per coat) and number of coats; null → paint not computed. */
  paint?: { coverageM2PerL: number; coats: number } | null;
  /** Strip foundation under exterior walls of the lowest floor; null → not computed. */
  foundation?: { widthM: number; depthM: number } | null;
  /** Prices in UZS per unit: brick (pcs), mortar (m³), floorCovering (m²), paint (L), roofing (m²), foundation (m³ concrete). */
  prices?: Partial<Record<QuantityPriceKey, number>>;
}

export type MissingParam = 'walls' | 'rooms' | 'roof' | 'brickSize' | 'paint' | 'foundation' | `price.${QuantityPriceKey}`;

export interface CostLine {
  key: QuantityPriceKey;
  quantity: number;
  /** common i18n unit key */
  unit: 'pcs' | 'm2' | 'm3' | 'l';
  unitPrice: number;
  total: number;
}

export interface FloorQuantities {
  floorId: string;
  name: string;
  level: number;
  wallsGrossArea: number;
  openingsArea: number;
  wallsNetArea: number;
  wallsVolume: number;
  floorArea: number;
  ceilingArea: number;
  paintArea: number;
}

export interface QuantityReport {
  floors: FloorQuantities[];
  /** One face of every wall: Σ length × height (m²). */
  wallsGrossArea: number;
  wallsNetArea: number;
  openingsArea: number;
  doorsCount: number;
  windowsCount: number;
  doorsArea: number;
  windowsArea: number;
  /** Masonry volume net of openings (m³). */
  wallsVolume: number;
  exteriorWallLength: number;
  /** Outer face of exterior walls minus their openings (m²). */
  facadeArea: number;
  bricks: number | null;
  /** Masonry mortar incl. reserve (m³). */
  mortarVolume: number | null;
  floorArea: number;
  /** Floor area incl. the floor covering reserve (m²). */
  floorCoveringArea: number;
  ceilingArea: number;
  /** Room side of the walls to paint (m²). */
  paintArea: number;
  paintLiters: number | null;
  roofArea: number | null;
  /** Strip foundation concrete under the exterior walls of the lowest floor (m³). */
  foundationVolume: number | null;
  costs: CostLine[];
  totalCost: number | null;
  missingParams: MissingParam[];
}

const sum = <T>(list: readonly T[], f: (x: T) => number): number => list.reduce((s, x) => s + f(x), 0);
const positive = (v: number | undefined | null): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

function floorQuantities(house: HouseModel, floor: Floor): FloorQuantities {
  const walls = house.walls.filter((w) => w.floorId === floor.id);
  const wallIds = new Set(walls.map((w) => w.id));
  const gross = sum(walls, (w) => wallGrossArea(w, floor));
  const net = sum(walls, (w) => wallNetArea(w, floor, house.openings));
  const rooms = house.rooms.filter((r) => r.floorId === floor.id);
  const floorArea = sum(rooms, (r) => polygonArea(r.polygon));
  const kindOf = new Map(walls.map((w) => [w.id, w.kind]));
  // an opening in an interior wall cuts the wall surface of the rooms on both sides
  const openingSides = sum(
    house.openings.filter((o) => wallIds.has(o.wallId)),
    (o) => openingArea(o) * (kindOf.get(o.wallId) === 'exterior' ? 1 : 2),
  );
  const roomWalls = sum(rooms, (r) => polygonPerimeter(r.polygon) * floor.height);
  return {
    floorId: floor.id,
    name: floor.name,
    level: floor.level,
    wallsGrossArea: gross,
    openingsArea: gross - net,
    wallsNetArea: net,
    wallsVolume: sum(walls, (w) => wallNetArea(w, floor, house.openings) * Math.max(0, w.thickness)),
    floorArea,
    ceilingArea: floorArea,
    paintArea: rooms.length ? Math.max(0, roomWalls - openingSides) : 0,
  };
}

/** Outer footprint of the top floor: exterior wall centerlines expanded by half their thickness. */
function roofFootprint(house: HouseModel): number | null {
  if (!house.floors.length) return null;
  const top = house.floors.reduce((a, b) => (b.level > a.level ? b : a));
  const onTop = house.walls.filter((w) => w.floorId === top.id);
  const exterior = onTop.filter((w) => w.kind === 'exterior');
  const walls: Wall[] = exterior.length ? exterior : onTop;
  const bb = boundingBox(walls.flatMap((w): Vec2[] => [w.start, w.end]));
  if (!bb) return null;
  const half = Math.max(0, ...walls.map((w) => w.thickness)) / 2;
  const w = bb.maxX - bb.minX + 2 * half;
  const d = bb.maxY - bb.minY + 2 * half;
  return w > 0 && d > 0 ? w * d : null;
}

function roofArea(house: HouseModel, roof: Roof | null): number | null {
  if (!roof) return null;
  const plan0 = roofFootprint(house);
  if (plan0 === null) return null;
  const bb = Math.sqrt(plan0); // only used to keep the overhang formula symmetric below
  void bb;
  const overhang = Math.max(0, Number.isFinite(roof.overhang) ? roof.overhang : 0);
  const top = house.floors.reduce((a, b) => (b.level > a.level ? b : a));
  const walls = house.walls.filter((w) => w.floorId === top.id);
  const ext = walls.filter((w) => w.kind === 'exterior');
  const used = ext.length ? ext : walls;
  const box = boundingBox(used.flatMap((w): Vec2[] => [w.start, w.end]));
  if (!box) return null;
  const half = Math.max(0, ...used.map((w) => w.thickness)) / 2;
  const plan = (box.maxX - box.minX + 2 * (half + overhang)) * (box.maxY - box.minY + 2 * (half + overhang));
  const pitchDeg = roof.type === 'flat' ? 0 : Math.min(75, Math.max(0, Number.isFinite(roof.pitchDeg) ? roof.pitchDeg : 0));
  return plan / Math.cos((pitchDeg * Math.PI) / 180);
}

function foundationVolume(house: HouseModel, params: QuantityParams): number | null {
  const f = params.foundation;
  if (!f || !positive(f.widthM) || !positive(f.depthM) || !house.floors.length) return null;
  const lowest = house.floors.reduce((a, b) => (b.level < a.level ? b : a));
  const length = sum(
    house.walls.filter((w) => w.floorId === lowest.id && w.kind === 'exterior'),
    (w) => wallLength(w),
  );
  return length > 0 ? length * f.widthM * f.depthM : null;
}

function openingsOnWalls(house: HouseModel): Opening[] {
  const wallIds = new Set(house.walls.filter((w) => house.floors.some((f) => f.id === w.floorId)).map((w) => w.id));
  return house.openings.filter((o) => wallIds.has(o.wallId));
}

function facadeArea(house: HouseModel): number {
  return sum(
    house.walls.filter((w) => w.kind === 'exterior'),
    (w) => {
      const floor = house.floors.find((f) => f.id === w.floorId);
      return floor ? wallNetArea(w, floor, house.openings) : 0;
    },
  );
}

export function computeQuantities(house: HouseModel, params: QuantityParams): QuantityReport {
  const missing: MissingParam[] = [];
  const waste = wasteFactor(params.wastePct);
  const floorWaste = wasteFactor(params.floorWastePct ?? params.wastePct);
  const floors = [...house.floors].sort((a, b) => a.level - b.level).map((f) => floorQuantities(house, f));
  const openings = openingsOnWalls(house);
  const doors = openings.filter((o) => o.kind === 'door');
  const windows = openings.filter((o) => o.kind === 'window');
  const wallsVolume = sum(floors, (f) => f.wallsVolume);
  const floorArea = sum(floors, (f) => f.floorArea);
  const paintArea = sum(floors, (f) => f.paintArea);

  if (!house.walls.length) missing.push('walls');
  if (!house.rooms.length) missing.push('rooms');

  const brick = isValidBrick(params.brick) ? params.brick : null;
  const perM3 = bricksPerCubicMeter(brick);
  const mortarPerM3 = mortarPerCubicMeter(brick);
  const hasMasonry = wallsVolume > 0;
  const bricks = perM3 !== null && hasMasonry ? Math.ceil(wallsVolume * perM3 * waste) : null;
  const mortarVolume = mortarPerM3 !== null && hasMasonry ? wallsVolume * mortarPerM3 * waste : null;
  if (!brick) missing.push('brickSize');

  const paint = params.paint;
  const paintOk = Boolean(paint && positive(paint.coverageM2PerL) && positive(paint.coats));
  const paintLiters = paint && paintOk && paintArea > 0 ? (paintArea * paint.coats * waste) / paint.coverageM2PerL : null;
  if (!paintOk) missing.push('paint');

  const roof = roofArea(house, house.roof);
  if (roof === null) missing.push('roof');
  const foundation = foundationVolume(house, params);
  if (!params.foundation || !positive(params.foundation.widthM) || !positive(params.foundation.depthM)) missing.push('foundation');

  const quantities: Record<QuantityPriceKey, { q: number | null; unit: CostLine['unit'] }> = {
    brick: { q: bricks, unit: 'pcs' },
    mortar: { q: mortarVolume, unit: 'm3' },
    floorCovering: { q: floorArea > 0 ? floorArea * floorWaste : null, unit: 'm2' },
    paint: { q: paintLiters, unit: 'l' },
    roofing: { q: roof === null ? null : roof * waste, unit: 'm2' },
    foundation: { q: foundation, unit: 'm3' },
  };
  const costs: CostLine[] = [];
  for (const key of QUANTITY_PRICE_KEYS) {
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
    floors,
    wallsGrossArea: sum(floors, (f) => f.wallsGrossArea),
    wallsNetArea: sum(floors, (f) => f.wallsNetArea),
    openingsArea: sum(floors, (f) => f.openingsArea),
    doorsCount: doors.length,
    windowsCount: windows.length,
    doorsArea: sum(doors, openingArea),
    windowsArea: sum(windows, openingArea),
    wallsVolume,
    exteriorWallLength: sum(
      house.walls.filter((w) => w.kind === 'exterior'),
      (w) => wallLength(w),
    ),
    facadeArea: facadeArea(house),
    bricks,
    mortarVolume,
    floorArea,
    floorCoveringArea: floorArea * floorWaste,
    ceilingArea: sum(floors, (f) => f.ceilingArea),
    paintArea,
    paintLiters,
    roofArea: roof,
    foundationVolume: foundation,
    costs,
    totalCost: costs.length ? sum(costs, (c) => c.total) : null,
    missingParams: missing,
  };
}
