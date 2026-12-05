import type { Measurement, MeasurementKind } from '../../core/db';
import type { NativeMeasureResult } from '../../core/native';

export type ManualKind = 'distance' | 'height' | 'area' | 'room';
export const MANUAL_KINDS: readonly ManualKind[] = ['distance', 'height', 'area', 'room'];
type Values = Measurement['values'];

/** Fields a manual kind needs: L (length), W (width), H (height). */
export const MANUAL_FIELDS: Readonly<Record<ManualKind, readonly ('length' | 'width' | 'height')[]>> = {
  distance: ['length'],
  height: ['height'],
  area: ['length', 'width'],
  room: ['length', 'width', 'height'],
};

/** Manual entry → stored values; null when a required field is missing or not positive. */
export function manualValues(kind: ManualKind, input: { length?: number | null; width?: number | null; height?: number | null }): Values | null {
  const need = MANUAL_FIELDS[kind];
  if (need.some((k) => !(input[k] && input[k]! > 0))) return null;
  const { length: l, width: w, height: h } = input as Record<'length' | 'width' | 'height', number>;
  switch (kind) {
    case 'distance':
      return { lengthM: l };
    case 'height':
      return { heightM: h };
    case 'area':
      return { lengthM: l, widthM: w, areaM2: l * w };
    case 'room':
      return { lengthM: l, widthM: w, heightM: h, areaM2: l * w, volumeM3: l * w * h };
  }
}

/** Native AR result → stored kind + values (total length = sum of measured segments). */
export function arValues(r: NativeMeasureResult): { kind: MeasurementKind; values: Values } {
  const total = r.segments.reduce((s, seg) => s + seg.lengthM, 0);
  const values: Values = { points: r.points.map(({ x, y, z }) => ({ x, y, z })) };
  if (total > 0 && r.mode !== 'height') values.lengthM = total;
  if (r.areaM2 !== null) values.areaM2 = r.areaM2;
  if (r.heightM !== null) values.heightM = r.heightM;
  else if (r.mode === 'height' && total > 0) values.heightM = total;
  if (r.areaM2 !== null && r.heightM !== null) values.volumeM3 = r.areaM2 * r.heightM;
  return { kind: r.mode, values };
}
