import { describe, expect, it } from 'vitest';
import {
  createEmptyHouse, distance, isHouseModel, openingFits, pointInPolygon, pointOnWall, polygonArea, polygonCentroid,
  polygonPerimeter, polylineLength, projectOnSegment, rectPolygon, snap, wallGrossArea, wallLength, wallNetArea, wallNormal,
} from '../geometry';
import type { Opening, Wall } from '../model';

const wall = (x1: number, y1: number, x2: number, y2: number, id = 'w1'): Wall => ({
  id, floorId: 'f', start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.3, height: null, kind: 'exterior', materials: {},
});
const opening = (o: Partial<Opening>): Opening => ({ id: 'o1', wallId: 'w1', kind: 'window', type: 'casement', offset: 2, width: 1, height: 1.2, sillHeight: 0.9, ...o });

describe('geometry', () => {
  it('measures wall length and distance', () => {
    expect(wallLength(wall(0, 0, 3, 4))).toBe(5);
    expect(distance({ x: 1, y: 1 }, { x: 1, y: 1 })).toBe(0);
  });

  it('computes polygon area/perimeter/centroid for a 10×6 rectangle', () => {
    const r = rectPolygon(0, 0, 10, 6);
    expect(polygonArea(r)).toBe(60);
    expect(polygonPerimeter(r)).toBe(32);
    expect(polygonCentroid(r)).toEqual({ x: 5, y: 3 });
  });

  it('area is orientation independent and 0 for degenerate input', () => {
    expect(polygonArea([...rectPolygon(0, 0, 2, 2)].reverse())).toBe(4);
    expect(polygonArea([{ x: 0, y: 0 }, { x: 1, y: 1 }])).toBe(0);
  });

  it('L-shaped polygon area', () => {
    const l = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 4 }, { x: 0, y: 4 }];
    expect(polygonArea(l)).toBe(12);
    expect(pointInPolygon({ x: 1, y: 1 }, l)).toBe(true);
    expect(pointInPolygon({ x: 3, y: 3 }, l)).toBe(false);
  });

  it('points on walls and projection', () => {
    const w = wall(0, 0, 10, 0);
    expect(pointOnWall(w, 2.5)).toEqual({ x: 2.5, y: 0 });
    expect(pointOnWall(w, 99)).toEqual({ x: 10, y: 0 });
    const p = projectOnSegment({ x: 4, y: 3 }, w.start, w.end);
    expect(p.offset).toBe(4);
    expect(p.distance).toBe(3);
    expect(wallNormal(w)).toEqual({ x: -0, y: 1 });
  });

  it('wall areas subtract openings and never go negative', () => {
    const w = wall(0, 0, 5, 0);
    const floor = { height: 3 };
    expect(wallGrossArea(w, floor)).toBe(15);
    expect(wallNetArea(w, floor, [opening({})])).toBeCloseTo(13.8);
    expect(wallNetArea(w, floor, [opening({ width: 20, height: 20 })])).toBe(0);
  });

  it('checks opening fit and overlap', () => {
    const w = wall(0, 0, 5, 0);
    expect(openingFits(w, 3, opening({}), [])).toBe(true);
    expect(openingFits(w, 3, opening({ offset: 0.2 }), [])).toBe(false);
    expect(openingFits(w, 3, opening({ sillHeight: 2.5 }), [])).toBe(false);
    expect(openingFits(w, 3, opening({}), [opening({ id: 'o2', offset: 2.5 })])).toBe(false);
  });

  it('polyline length and snapping', () => {
    expect(polylineLength([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 4 }])).toBe(7);
    expect(snap(1.234)).toBeCloseTo(1.25);
  });

  it('creates a valid empty house', () => {
    const h = createEmptyHouse('Test');
    expect(isHouseModel(h)).toBe(true);
    expect(h.floors).toHaveLength(1);
    expect(isHouseModel({ ...h, floors: [] })).toBe(false);
  });
});
