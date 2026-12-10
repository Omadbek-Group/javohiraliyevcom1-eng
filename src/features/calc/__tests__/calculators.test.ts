import { describe, expect, it } from 'vitest';
import { CALCULATORS, findCalculator, parseInputs, runCalculator } from '../calculators';

describe('calculators', () => {
  it('every calculator gives finite results for its defaults', () => {
    for (const def of CALCULATORS) {
      const parsed = parseInputs(def, {});
      expect(parsed.ok, def.id).toBe(true);
      if (parsed.ok) expect(runCalculator(def, parsed.values), def.id).not.toBeNull();
    }
  });

  it('brick count follows (L×H − S) × t × 394.5 × (1 + w)', () => {
    const def = findCalculator('brick')!;
    const parsed = parseInputs(def, { length: '10', height: '3', thickness: '0.25', opening: '0', waste: '0' });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const count = runCalculator(def, parsed.values)!.find((o) => o.key === 'count')!;
    expect(count.value).toBe(Math.ceil(30 * 0.25 * 394.5));
  });

  it('rejects zero dimensions and negative values', () => {
    const def = findCalculator('concrete')!;
    const parsed = parseInputs(def, { length: '0', width: '-1' });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.invalid).toEqual(['length', 'width']);
  });

  const run = (id: string, raw: Record<string, string>) => {
    const parsed = parseInputs(findCalculator(id)!, raw);
    if (!parsed.ok) throw new Error(`invalid: ${parsed.invalid.join(',')}`);
    return Object.fromEntries(runCalculator(findCalculator(id)!, parsed.values)!.map((o) => [o.key, o.value]));
  };

  it('cement-sand plaster uses about twice the mass of gypsum plaster', () => {
    const wall = { length: '10', height: '3', opening: '0', thickness: '20' };
    const gypsum = run('plaster', wall);
    const cement = run('plasterCement', wall);
    expect(gypsum.weight).toBeCloseTo(30 * 20 * 0.85);
    expect(cement.weight).toBeCloseTo(30 * 20 * 1.7);
    expect(cement.bags).toBe(Math.ceil((30 * 20 * 1.7) / 25));
  });

  it('baseboard asks for the room perimeter and the total door width', () => {
    expect(findCalculator('baseboard')!.inputs.map((i) => i.id)).toEqual(['perimeter', 'doors', 'waste']);
    const r = run('baseboard', { perimeter: '16', doors: '0.9', waste: '0' });
    expect(r.length).toBeCloseTo(15.1);
    expect(r.count).toBe(Math.ceil(15.1 / 2.5));
  });
});
