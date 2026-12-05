import { describe, expect, it } from 'vitest';
import { TEMPLATE_BUILDERS } from '../templates';

describe('studio templates', () => {
  it.each(Object.keys(TEMPLATE_BUILDERS))('%s builds walls, openings and rooms', (id) => {
    const house = TEMPLATE_BUILDERS[id]!();
    expect(house.walls.length).toBeGreaterThanOrEqual(4);
    expect(house.openings.length).toBeGreaterThan(0);
    expect(house.rooms.length).toBeGreaterThan(0);
  });

  it('family template has two floors with their own walls', () => {
    const house = TEMPLATE_BUILDERS.family!();
    expect(house.floors).toHaveLength(2);
    for (const f of house.floors) expect(house.walls.some((w) => w.floorId === f.id)).toBe(true);
  });
});
