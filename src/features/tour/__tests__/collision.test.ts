import { describe, expect, it } from 'vitest';
import { createEmptyHouse, rectPolygon } from '../../../core/geometry';
import type { HouseModel, Opening, Stair, Wall } from '../../../core/model';
import { BODY_RADIUS, moveWithCollision, resolveCollision, wallSegments, type Segment } from '../lib/collision';
import { roomInteriorPoint, spawnPoint, stairMoveAt, walkthroughWaypoints } from '../lib/navigation';

const wall = (id: string, floorId: string, x1: number, y1: number, x2: number, y2: number): Wall => ({
  id,
  floorId,
  start: { x: x1, y: y1 },
  end: { x: x2, y: y2 },
  thickness: 0.2,
  height: null,
  kind: 'interior',
  materials: {},
});

const door = (wallId: string, offset: number, width = 0.9): Opening => ({ id: `d-${wallId}`, wallId, kind: 'door', type: 'single', offset, width, height: 2.1, sillHeight: 0 });

function twoRooms(withDoor: boolean): HouseModel {
  const h = createEmptyHouse('test');
  const f = h.floors[0]?.id as string;
  // room A: x 0..4, room B: x 4..8, y 0..4; shared wall at x = 4
  return {
    ...h,
    walls: [wall('w1', f, 0, 0, 8, 0), wall('w2', f, 8, 0, 8, 4), wall('w3', f, 8, 4, 0, 4), wall('w4', f, 0, 4, 0, 0), wall('mid', f, 4, 0, 4, 4)],
    openings: withDoor ? [door('mid', 2)] : [],
    rooms: [
      { id: 'A', floorId: f, name: 'A', kind: 'living', polygon: rectPolygon(0, 0, 4, 4) },
      { id: 'B', floorId: f, name: 'B', kind: 'bedroom', polygon: rectPolygon(4, 0, 4, 4) },
    ],
  };
}

describe('collision', () => {
  const seg = [{ a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, halfThickness: 0.1 }];
  const minDist = BODY_RADIUS + 0.1;

  it('stops the body at radius + half thickness from the wall', () => {
    const p = moveWithCollision({ x: 2, y: 1 }, { x: 0, y: -2 }, seg);
    expect(p.x).toBeCloseTo(2, 6);
    expect(p.y).toBeCloseTo(minDist, 6);
  });

  it('slides along the wall when moving diagonally into it', () => {
    const p = moveWithCollision({ x: 1, y: 1 }, { x: 1, y: -1 }, seg);
    expect(p.x).toBeCloseTo(2, 6);
    expect(p.y).toBeCloseTo(minDist, 6);
  });

  it('does not tunnel through a thin wall on a huge step', () => {
    const p = moveWithCollision({ x: 2, y: 1 }, { x: 0, y: -50 }, seg);
    expect(p.y).toBeGreaterThan(0);
  });

  it('keeps clear of both walls in a corner', () => {
    const corner = [...seg, { a: { x: 0, y: 0 }, b: { x: 0, y: 4 }, halfThickness: 0.1 }];
    const p = moveWithCollision({ x: 1, y: 1 }, { x: -3, y: -3 }, corner);
    expect(p.x).toBeGreaterThanOrEqual(minDist - 1e-6);
    expect(p.y).toBeGreaterThanOrEqual(minDist - 1e-6);
  });

  it('pushes a body that starts exactly on the centerline out of the wall', () => {
    const p = resolveCollision({ x: 2, y: 0 }, seg);
    expect(Math.abs(p.y)).toBeCloseTo(minDist, 6);
  });

  it('ignores zero and non-finite movement', () => {
    expect(moveWithCollision({ x: 2, y: 1 }, { x: 0, y: 0 }, seg)).toEqual({ x: 2, y: 1 });
    expect(moveWithCollision({ x: 2, y: 1 }, { x: Number.NaN, y: 0 }, seg)).toEqual({ x: 2, y: 1 });
  });
});

describe('wall segments and doors', () => {
  it('cuts door spans out of walls so the walker passes through', () => {
    const house = twoRooms(true);
    const f = house.floors[0]?.id as string;
    const segs = wallSegments(house, f);
    expect(segs).toHaveLength(8); // 4 outer + middle wall split in two + 2 flat door jambs
    const through = moveWithCollision({ x: 3, y: 2 }, { x: 2, y: 0 }, segs);
    expect(through.x).toBeCloseTo(5, 6);
  });

  it('blocks the same move without a door', () => {
    const house = twoRooms(false);
    const segs = wallSegments(house, house.floors[0]?.id as string);
    const p = moveWithCollision({ x: 3, y: 2 }, { x: 2, y: 0 }, segs);
    expect(p.x).toBeCloseTo(4 - 0.1 - BODY_RADIUS, 6);
  });

  const thickMid = (thickness: number, doorWidth: number): Segment[] => {
    const base = twoRooms(true);
    const house: HouseModel = {
      ...base,
      walls: base.walls.map((w) => (w.id === 'mid' ? { ...w, thickness } : w)),
      openings: [door('mid', 2, doorWidth)],
    };
    return wallSegments(house, house.floors[0]?.id as string);
  };

  it('lets the walker through a 0.9 m door in a 0.51 m thick wall (flat jambs, no capsule bulge)', () => {
    const p = moveWithCollision({ x: 3, y: 2 }, { x: 2, y: 0 }, thickMid(0.51, 0.9));
    expect(p.x).toBeCloseTo(5, 6);
    expect(p.y).toBeCloseTo(2, 6);
  });

  it('lets the walker through a 0.8 m door in a 0.38 m wall', () => {
    const p = moveWithCollision({ x: 3, y: 2 }, { x: 2, y: 0 }, thickMid(0.38, 0.8));
    expect(p.x).toBeCloseTo(5, 6);
  });

  it('blocks a 0.4 m gap that is narrower than the body', () => {
    const p = moveWithCollision({ x: 3, y: 2 }, { x: 2, y: 0 }, thickMid(0.51, 0.4));
    expect(p.x).toBeLessThan(4);
  });
});

describe('navigation', () => {
  it('spawns in the living room interior', () => {
    const house = twoRooms(true);
    const s = spawnPoint(house);
    expect(s?.pos).toEqual({ x: 2, y: 2 });
  });

  it('finds an interior point for an L-shaped room whose centroid lies outside', () => {
    const L = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 4 },
      { x: 0, y: 4 },
    ];
    const p = roomInteriorPoint({ polygon: L });
    expect(p.x < 1 || p.y < 1).toBe(true);
  });

  it('routes the walk-through via the door center', () => {
    const house = twoRooms(true);
    const pts = walkthroughWaypoints(house, house.floors[0]?.id as string, 'A');
    expect(pts).toEqual([
      { x: 2, y: 2 },
      { x: 4, y: 2 },
      { x: 6, y: 2 },
    ]);
  });

  it('offers stairs up on the lower floor and down on the upper floor', () => {
    const base = twoRooms(true);
    const ground = base.floors[0] as HouseModel['floors'][number];
    const upper = { ...ground, id: 'f1', level: 1, elevation: 3, name: '1' };
    const house: HouseModel = {
      ...base,
      floors: [ground, upper],
      stairs: [{ id: 's', floorId: ground.id, kind: 'straight', position: { x: 2, y: 2 }, rotation: 0, width: 1, length: 3, steps: 16 }],
    };
    const up = stairMoveAt(house, ground.id, { x: 2, y: 2 });
    expect(up?.direction).toBe('up');
    expect(up?.targetFloorId).toBe('f1');
    expect(up?.target.x).toBeCloseTo(2 + 1.5 + 0.6, 6);
    const down = stairMoveAt(house, 'f1', { x: 3, y: 2 });
    expect(down?.direction).toBe('down');
    expect(stairMoveAt(house, ground.id, { x: 6, y: 2 })).toBeNull();
  });

  it('does not route the walk-through through a door the walker cannot pass (high sill)', () => {
    const base = twoRooms(true);
    const house: HouseModel = { ...base, openings: [{ ...door('mid', 2), sillHeight: 0.5 }] };
    expect(walkthroughWaypoints(house, house.floors[0]?.id as string, 'A')).toEqual([{ x: 2, y: 2 }]);
  });

  /** Two floors with the same two rooms; the stair is in room A on the ground floor. */
  const twoFloors = (kind: Stair['kind'], x: number): HouseModel => {
    const base = twoRooms(true);
    const ground = base.floors[0] as HouseModel['floors'][number];
    const upper = { ...ground, id: 'f1', level: 1, elevation: 3, name: '1' };
    const upperRooms = base.rooms.map((r) => ({ ...r, id: `${r.id}1`, floorId: 'f1' }));
    const stair: Stair = { id: 's', floorId: ground.id, kind, position: { x, y: 2 }, rotation: 0, width: 1.6, length: 2.4, steps: 16 };
    return { ...base, floors: [ground, upper], rooms: [...base.rooms, ...upperRooms], stairs: [stair] };
  };

  it('exits a U-shaped stair next to its start, on the second flight side', () => {
    const house = twoFloors('u-shape', 2);
    const ground = house.floors[0]?.id as string;
    const up = stairMoveAt(house, ground, { x: 2, y: 2 });
    expect(up?.target.x).toBeCloseTo(2 - 1.2 - 0.6, 6);
    expect(up?.target.y).toBeCloseTo(2 + 0.4, 6);
    const down = stairMoveAt(house, 'f1', { x: 2, y: 2 });
    expect(down?.target.x).toBeCloseTo(0.2, 6);
    expect(down?.target.y).toBeCloseTo(2 - 0.4, 6);
  });

  it('steps off an L-shaped stair to the side of its far end', () => {
    const house = twoFloors('l-shape', 2);
    const up = stairMoveAt(house, house.floors[0]?.id as string, { x: 2, y: 2 });
    expect(up?.target.x).toBeCloseTo(2 + 1.2 - 0.8, 6);
    expect(up?.target.y).toBeCloseTo(2 + 0.8 + 0.6, 6);
  });

  it('moves a stair exit that would land outside the house into the nearest room', () => {
    // straight stair against the outer wall at x = 8: its far end + step-off is outside (x > 8)
    const house = twoFloors('straight', 7);
    const up = stairMoveAt(house, house.floors[0]?.id as string, { x: 7, y: 2 });
    expect(up?.targetFloorId).toBe('f1');
    expect(up?.target).toEqual({ x: 6, y: 2 }); // interior point of room B on the upper floor
  });
});
