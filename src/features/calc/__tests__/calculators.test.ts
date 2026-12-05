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
});
