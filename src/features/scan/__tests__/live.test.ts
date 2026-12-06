import { describe, expect, it } from 'vitest';
import type { NativeMeasureResult } from '../../../core/native';
import { roomFromLiveScan } from '../live';

const result = (extra: Partial<NativeMeasureResult> = {}): NativeMeasureResult => ({
  mode: 'room', // the native side reports 'scan'; the converter does not read it
  points: [{ x: 1, y: 0, z: 1 }, { x: 6, y: 0, z: 1 }, { x: 6, y: 0, z: -3 }, { x: 1, y: 0, z: -3 }, { x: 1, y: 2.7, z: -3 }],
  segments: [], areaM2: 20, heightM: 2.7, accuracyM: 0.02, snapshotBase64: null, trackingQuality: 'good',
  openings: [{ edgeIndex: 0, kind: 'door', offset: 1.45, width: 0.9, height: 2.1, sillHeight: 0 }],
  ...extra,
});

describe('roomFromLiveScan', () => {
  it('turns floor corners + ceiling point into a centered room with openings', () => {
    const room = roomFromLiveScan(result())!;
    expect(room.polygon).toEqual([{ x: -2.5, y: 2 }, { x: 2.5, y: 2 }, { x: 2.5, y: -2 }, { x: -2.5, y: -2 }]);
    expect(room.height).toBe(2.7);
    expect(room.openings[0]).toMatchObject({ edgeIndex: 0, kind: 'door', offset: 1.45, confidence: 0.9 });
    expect(room.scaleMethod).toBe('ar');
  });

  it('needs three corners and a height', () => {
    expect(roomFromLiveScan(result({ heightM: null }))).toBeNull();
    expect(roomFromLiveScan(result({ points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 2, z: 0 }] }))).toBeNull();
  });
});
