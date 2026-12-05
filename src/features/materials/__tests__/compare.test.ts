import { describe, expect, it } from 'vitest';
import type { Material } from '../../../core/db';
import { cheapestId } from '../screens';

const m = (id: string, price: number | null, unit = 'pcs'): Material => ({ id, name: id, category: 'brick', unit, price, createdAt: 0, updatedAt: 0 });

describe('cheapestId', () => {
  it('picks the lowest price among same-unit materials', () => {
    expect(cheapestId([m('a', 900), m('b', 800), m('c', null)])).toBe('b');
  });
  it('refuses to compare mixed units or a single price', () => {
    expect(cheapestId([m('a', 900, 'pcs'), m('b', 800, 'm²')])).toBeNull();
    expect(cheapestId([m('a', 900), m('b', null)])).toBeNull();
  });
});
