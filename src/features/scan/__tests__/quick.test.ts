import { describe, expect, it } from 'vitest';
import { polygonArea } from '../../../core/geometry';
import { averageRay, cameraRay, ceilingHeight, floorPoint, roomFromCorners, roomFromWalls } from '../quick';

describe('quick room scan geometry', () => {
  it('upright phone looks horizontally, flat phone looks straight down', () => {
    const upright = cameraRay(0, 90, 0);
    expect(upright.x).toBeCloseTo(0);
    expect(upright.y).toBeCloseTo(1);
    expect(upright.z).toBeCloseTo(0);
    expect(cameraRay(0, 0, 0).z).toBeCloseTo(-1);
  });

  it('hits the floor at distance h when tilted 45° down', () => {
    const p = floorPoint(cameraRay(0, 45, 0), 1.5);
    expect(p?.x).toBeCloseTo(0);
    expect(p?.y).toBeCloseTo(1.5);
  });

  it('turning (alpha) rotates the floor point around the phone', () => {
    const p = floorPoint(cameraRay(90, 45, 0), 1.5);
    expect(Math.hypot(p?.x ?? 0, p?.y ?? 0)).toBeCloseTo(1.5);
    expect(p?.y).toBeCloseTo(0);
  });

  it('rejects rays at or above the horizon', () => {
    expect(floorPoint(cameraRay(0, 90, 0), 1.5)).toBeNull();
    expect(floorPoint(cameraRay(0, 120, 0), 1.5)).toBeNull();
  });

  it('measures the ceiling above the corner in the aimed direction', () => {
    const corners = [{ x: 0, y: 2 }, { x: 2, y: 0 }];
    // aim north, 45° up: wall base 2 m away → ceiling 2 m above the phone
    expect(ceilingHeight(cameraRay(0, 135, 0), 1.4, corners)).toBeCloseTo(3.4);
    expect(ceilingHeight(cameraRay(0, 60, 0), 1.4, corners)).toBeNull();
  });

  it('averages rays across the heading wrap', () => {
    const r = averageRay([cameraRay(359, 45, 0), cameraRay(1, 45, 0)]);
    expect(r?.x).toBeCloseTo(0);
    expect(r?.y).toBeGreaterThan(0);
  });

  it('builds a room from four tapped corners', () => {
    const room = roomFromCorners([{ x: -2, y: -1.5 }, { x: 2, y: -1.5 }, { x: 2, y: 1.5 }, { x: -2, y: 1.5 }], 2.7);
    expect(room && polygonArea(room.polygon)).toBeCloseTo(12);
    expect(room?.height).toBe(2.7);
    expect(roomFromCorners([{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 0, y: 0.5 }], 2.7)).toBeNull();
  });

  it('builds a rectangle from four wall distances (tilt-only phones)', () => {
    const room = roomFromWalls([2, 1.5, 1, 2], 2.6);
    expect(room && polygonArea(room.polygon)).toBeCloseTo(3.5 * 3);
    expect(room?.polygon).toHaveLength(4);
  });
});
