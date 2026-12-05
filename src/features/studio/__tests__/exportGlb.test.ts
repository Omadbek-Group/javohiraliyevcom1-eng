import { describe, expect, it } from 'vitest';
import type { RoomScanResult } from '../../../core/model';
import { houseFromRoomScan } from '../convert';
import { houseToGlb } from '../exportGlb';

const scan = {
  polygon: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }],
  height: 2.7,
  confidence: 0.9,
  scaleMethod: 'known_length',
  unknownRegions: [],
  edgeConfidence: [0.9, 0.9, 0.9, 0.9],
  walls: [],
  openings: [{ edgeIndex: 0, kind: 'door', offset: 1.5, width: 0.9, height: 2.1, sillHeight: 0, confidence: 0.8 }],
  colors: { wall: '#c8aa96', floor: '#785028', ceiling: null },
} as unknown as RoomScanResult;

describe('houseToGlb', () => {
  it('writes a binary glTF of the scanned room', async () => {
    const blob = await houseToGlb(houseFromRoomScan(scan), 'low');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    expect(new TextDecoder().decode(bytes.slice(0, 4))).toBe('glTF');
    expect(view.getUint32(4, true)).toBe(2);
    expect(view.getUint32(8, true)).toBe(bytes.length);
    const json = JSON.parse(new TextDecoder().decode(bytes.slice(20, 20 + view.getUint32(12, true)))) as { meshes: unknown[]; materials: { pbrMetallicRoughness: { baseColorFactor: number[] } }[] };
    // 3 plain walls + door wall split in 3 (left, above the door, right) + floor slab
    expect(json.meshes.length).toBeGreaterThanOrEqual(7);
    expect(json.materials.length).toBeGreaterThanOrEqual(2);
  });
});
