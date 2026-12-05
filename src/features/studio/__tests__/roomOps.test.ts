import { describe, expect, it } from 'vitest';
import { pointInPolygon, pointOnWall, polygonArea, polygonCentroid } from '../../../core/geometry';
import type { HouseModel, RoomScanResult, Vec2 } from '../../../core/model';
import { houseFromRoomScan } from '../convert';
import { addRoomScan, moveRoom, roomWallIds, rotateRoom } from '../model/roomOps';

const rect = (w: number, h: number): Vec2[] => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
const scan = (polygon: Vec2[], doorEdge: number | null, offset = 1): RoomScanResult => ({
  jobId: 'j', polygon, height: 2.7, confidence: 0.9, scaleMethod: 'known_length', unknownRegions: [], edgeConfidence: polygon.map(() => 0.9),
  openings: doorEdge === null ? [] : [{ edgeIndex: doorEdge, kind: 'door', offset, width: 0.9, height: 2.1, sillHeight: 0, confidence: 0.8 }],
});
const doorCenter = (house: HouseModel, i: number): Vec2 => {
  const o = house.openings[i]!;
  return pointOnWall(house.walls.find((w) => w.id === o.wallId)!, o.offset);
};

describe('addRoomScan', () => {
  it('joins two rooms through their doors, the new room on the far side', () => {
    const first = houseFromRoomScan(scan(rect(5, 4), 1, 2)); // door in the wall x = 5
    const { house, placement } = addRoomScan(first, scan(rect(3, 3), 0, 1.5));
    expect(placement).toBe('door');
    expect(house.rooms).toHaveLength(2);
    expect(house.walls).toHaveLength(8);
    const a = doorCenter(house, 0);
    const b = doorCenter(house, 1);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(0.12, 6); // back-to-back walls, doors aligned
    const second = house.rooms[1]!;
    expect(polygonArea(second.polygon)).toBeCloseTo(9, 6);
    expect(polygonCentroid(second.polygon).x).toBeGreaterThan(5); // beyond the first room's door wall
    expect(house.rooms[0]!.polygon.some((p) => pointInPolygon(p, second.polygon))).toBe(false);
  });

  it('places the room beside the plan when there is no door pair', () => {
    const { house, placement } = addRoomScan(houseFromRoomScan(scan(rect(5, 4), null)), scan(rect(3, 3), 0));
    expect(placement).toBe('beside');
    expect(Math.min(...house.rooms[1]!.polygon.map((p) => p.x))).toBeGreaterThan(5);
  });
});

describe('moveRoom / rotateRoom', () => {
  it('moves and rotates a room with its own walls only', () => {
    const { house } = addRoomScan(houseFromRoomScan(scan(rect(5, 4), null)), scan(rect(3, 3), null));
    const [r1, r2] = house.rooms;
    const moved = moveRoom(house, r2!.id, { x: 1, y: 2 });
    expect(moved.walls.slice(0, 4)).toEqual(house.walls.slice(0, 4));
    expect(roomWallIds(moved, moved.rooms[1]!).size).toBe(4);
    expect(moved.rooms[1]!.polygon[0]).toEqual({ x: house.rooms[1]!.polygon[0]!.x + 1, y: house.rooms[1]!.polygon[0]!.y + 2 });
    const turned = rotateRoom(moved, r2!.id, Math.PI / 2);
    expect(polygonArea(turned.rooms[1]!.polygon)).toBeCloseTo(9, 6);
    expect(roomWallIds(turned, turned.rooms[1]!).size).toBe(4);
    expect(turned.rooms[0]).toEqual(r1);
  });
});
