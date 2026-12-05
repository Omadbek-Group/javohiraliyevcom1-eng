/**
 * Pure masonry math shared by the project quantity takeoff and the estimate screens.
 * Volume method: a masonry unit occupies (L + joint) × (W + joint) × (H + joint) of wall volume,
 * so the count does not depend on the laying pattern, only on the wall volume.
 */

export interface BrickSize {
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  jointMm: number;
}

export type MasonryUnitId = 'brickSingle' | 'brickThick' | 'gasBlock' | 'cinderBlock';

/** Common nominal sizes in Uzbekistan (GOST 530 brick, AAC block, cinder block). The user can override every value. */
export const MASONRY_PRESETS: readonly { id: MasonryUnitId; size: BrickSize }[] = [
  { id: 'brickSingle', size: { lengthMm: 250, widthMm: 120, heightMm: 65, jointMm: 10 } },
  { id: 'brickThick', size: { lengthMm: 250, widthMm: 120, heightMm: 88, jointMm: 10 } },
  { id: 'gasBlock', size: { lengthMm: 600, widthMm: 300, heightMm: 200, jointMm: 3 } },
  { id: 'cinderBlock', size: { lengthMm: 390, widthMm: 190, heightMm: 188, jointMm: 10 } },
];

const MM = 1000;

export function isValidBrick(b: BrickSize | null | undefined): b is BrickSize {
  if (!b) return false;
  const dims = [b.lengthMm, b.widthMm, b.heightMm];
  return dims.every((d) => Number.isFinite(d) && d > 0) && Number.isFinite(b.jointMm) && b.jointMm >= 0;
}

/** Units per m³ of masonry including mortar joints; null for invalid sizes. */
export function bricksPerCubicMeter(b: BrickSize | null | undefined): number | null {
  if (!isValidBrick(b)) return null;
  const module = ((b.lengthMm + b.jointMm) / MM) * ((b.widthMm + b.jointMm) / MM) * ((b.heightMm + b.jointMm) / MM);
  return 1 / module;
}

/** Mortar volume per m³ of masonry = 1 − (units per m³ × net unit volume). */
export function mortarPerCubicMeter(b: BrickSize | null | undefined): number | null {
  const perM3 = bricksPerCubicMeter(b);
  if (perM3 === null || !b) return null;
  const unitVolume = (b.lengthMm / MM) * (b.widthMm / MM) * (b.heightMm / MM);
  return Math.max(0, 1 - perM3 * unitVolume);
}

/** Multiplier for a waste/reserve percentage; invalid or negative input counts as 0 %. */
export const wasteFactor = (pct: number | null | undefined): number =>
  1 + (typeof pct === 'number' && Number.isFinite(pct) && pct > 0 ? pct : 0) / 100;
