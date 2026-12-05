import { describe, expect, it } from 'vitest';
import { arValues, manualValues } from '../values';

describe('measure values', () => {
  it('computes room area and volume from manual input', () => {
    expect(manualValues('room', { length: 4, width: 3, height: 2.5 })).toEqual({ lengthM: 4, widthM: 3, heightM: 2.5, areaM2: 12, volumeM3: 30 });
  });
  it('rejects missing or non-positive fields', () => {
    expect(manualValues('area', { length: 4, width: null })).toBeNull();
    expect(manualValues('distance', { length: 0 })).toBeNull();
  });
  it('sums AR segments and keeps native area', () => {
    const r = arValues({ mode: 'polyline', points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 0, z: 2 }], segments: [{ from: 0, to: 1, lengthM: 1 }, { from: 1, to: 2, lengthM: 2 }], areaM2: null, heightM: null, accuracyM: 0.01, snapshotBase64: null });
    expect(r.kind).toBe('polyline');
    expect(r.values.lengthM).toBe(3);
    expect(r.values.areaM2).toBeUndefined();
  });
});
