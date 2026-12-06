import { describe, expect, it } from 'vitest';
import type { NativeMeasureResult } from '../../../core/native';
import { roomFromDimensions, roomFromLiveScan } from '../live';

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

describe('roomFromDimensions', () => {
  it('builds a centered rectangle with evenly spaced doors and windows', () => {
    const room = roomFromDimensions(5, 4, 2.7, 1, 2);
    expect(room.polygon).toEqual([{ x: -2.5, y: -2 }, { x: 2.5, y: -2 }, { x: 2.5, y: 2 }, { x: -2.5, y: 2 }]);
    expect(room.openings).toEqual([
      expect.objectContaining({ edgeIndex: 0, kind: 'door', offset: 2.5, width: 0.9, sillHeight: 0 }),
      expect.objectContaining({ edgeIndex: 2, kind: 'window', offset: 2.5, sillHeight: 0.9 }),
      expect.objectContaining({ edgeIndex: 3, kind: 'window', offset: 2 }),
    ]);
  });

  it('skips openings that do not fit a short wall and keeps windows under a low ceiling', () => {
    const room = roomFromDimensions(1.5, 1.2, 2, 4, 0);
    expect(room.openings.map((o) => o.edgeIndex)).toEqual([0, 2]); // 0.9 m door + gaps does not fit the 1.2 m walls
    expect(roomFromDimensions(4, 3, 2, 0, 1).openings[0]!.height).toBeCloseTo(0.9, 6);
    expect(roomFromDimensions(1.2, 1.2, 2.5, 0, 0).openings).toEqual([]);
  });
});
