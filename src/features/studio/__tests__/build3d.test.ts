import { describe, expect, it } from 'vitest';
import { wallPieces } from '../build3d';

const area = (ps: ReturnType<typeof wallPieces>) => ps.reduce((s, p) => s + (p.a1 - p.a0) * (p.y1 - p.y0), 0);

describe('wallPieces', () => {
  it('keeps a wall without openings whole', () => {
    expect(wallPieces(5, 2.7, [])).toEqual([{ a0: 0, a1: 5, y0: 0, y1: 2.7 }]);
  });

  it('cuts a door and a window out of the wall area', () => {
    const door = { offset: 1.5, width: 0.9, height: 2.1, sillHeight: 0 };
    const win = { offset: 3.5, width: 1.2, height: 1.2, sillHeight: 0.9 };
    const pieces = wallPieces(5, 2.7, [win, door]);
    expect(area(pieces)).toBeCloseTo(5 * 2.7 - 0.9 * 2.1 - 1.2 * 1.2, 6);
    expect(pieces.every((p) => p.a1 > p.a0 && p.y1 > p.y0)).toBe(true);
    // nothing solid inside the door
    expect(pieces.some((p) => p.a0 < 1.5 && p.a1 > 1.5 && p.y0 < 1 && p.y1 > 1)).toBe(false);
  });

  it('clamps openings that stick out of the wall and ignores overlaps', () => {
    const pieces = wallPieces(2, 2.5, [{ offset: 0.2, width: 1, height: 2, sillHeight: 0 }, { offset: 0.5, width: 0.4, height: 1, sillHeight: 0.5 }]);
    expect(area(pieces)).toBeCloseTo(2 * 2.5 - 0.7 * 2, 6);
  });
});
