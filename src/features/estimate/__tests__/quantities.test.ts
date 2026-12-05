import { describe, expect, it } from 'vitest';
import { createEmptyHouse, rectPolygon } from '../../../core/geometry';
import type { HouseModel, Wall } from '../../../core/model';
import { bricksPerCubicMeter, computeQuantities } from '../quantities';

function box(): HouseModel {
  const h = createEmptyHouse('Box');
  const f = h.floors[0]!;
  const pts = rectPolygon(0, 0, 10, 8);
  const walls: Wall[] = pts.map((p, i) => ({
    id: `w${i}`, floorId: f.id, start: p, end: pts[(i + 1) % 4]!, thickness: 0.25, height: null, kind: 'exterior', materials: {},
  }));
  return {
    ...h,
    floors: [{ ...f, height: 3 }],
    walls,
    openings: [{ id: 'd', wallId: 'w0', kind: 'door', type: 'single', offset: 5, width: 1, height: 2, sillHeight: 0 }],
    rooms: [{ id: 'r', floorId: f.id, name: 'Zal', kind: 'living', polygon: pts }],
    roof: { type: 'gable', pitchDeg: 30, overhang: 0, ridgeAxis: 'x', thickness: 0.2 },
  };
}

describe('computeQuantities', () => {
  it('derives wall, opening and floor areas from geometry', () => {
    const q = computeQuantities(box(), { wastePct: 0 });
    expect(q.wallsGrossArea).toBeCloseTo(108); // perimeter 36 × 3
    expect(q.openingsArea).toBeCloseTo(2);
    expect(q.wallsNetArea).toBeCloseTo(106);
    expect(q.wallsVolume).toBeCloseTo(26.5);
    expect(q.floorArea).toBeCloseTo(80);
    expect(q.roofArea).toBeCloseTo((10.25 * 8.25) / Math.cos(Math.PI / 6)); // outer wall footprint (centerline + t/2)
    expect(q.missingParams).toEqual(expect.arrayContaining(['brickSize', 'paint']));
  });
  it('counts bricks with joints and waste, and prices lines', () => {
    const brick = { lengthMm: 250, widthMm: 120, heightMm: 65, jointMm: 10 };
    expect(bricksPerCubicMeter(brick)).toBeCloseTo(394.5, 0);
    const q = computeQuantities(box(), { wastePct: 5, brick, prices: { brick: 1500 } });
    expect(q.bricks).toBe(Math.ceil(26.5 * bricksPerCubicMeter(brick)! * 1.05));
    expect(q.costs.find((c) => c.key === 'brick')?.total).toBe(q.bricks! * 1500);
    expect(q.missingParams).toContain('price.floorCovering');
  });
  it('asks for data on an empty model', () => {
    const q = computeQuantities(createEmptyHouse('E'), { wastePct: 5 });
    expect(q.missingParams).toEqual(expect.arrayContaining(['walls', 'rooms', 'roof']));
    expect(q.totalCost).toBeNull();
    expect(bricksPerCubicMeter({ lengthMm: 0, widthMm: 1, heightMm: 1, jointMm: 0 })).toBeNull();
  });
});
