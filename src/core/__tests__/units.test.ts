import { describe, expect, it } from 'vitest';
import { convert, fromDisplay, quantityOf, toDisplay } from '../units';

describe('units', () => {
  it('converts lengths', () => {
    expect(convert(1, 'm', 'cm')).toBeCloseTo(100);
    expect(convert(1, 'ft', 'm')).toBeCloseTo(0.3048);
    expect(convert(250, 'mm', 'm')).toBeCloseTo(0.25);
  });
  it('converts areas including sotix and hectares', () => {
    expect(convert(1, 'sotix', 'm2')).toBe(100);
    expect(convert(1, 'ha', 'sotix')).toBe(100);
    expect(convert(1, 'm2', 'ft2')).toBeCloseTo(10.7639, 3);
  });
  it('converts volume and mass', () => {
    expect(convert(1, 'm3', 'l')).toBeCloseTo(1000);
    expect(convert(1, 't', 'kg')).toBe(1000);
    expect(convert(1, 'lb', 'kg')).toBeCloseTo(0.45359237);
  });
  it('rejects mismatched quantities', () => {
    expect(() => convert(1, 'm', 'm2')).toThrow();
    expect(quantityOf('gal')).toBe('volume');
  });
  it('round-trips display units', () => {
    expect(toDisplay(10, 'length', 'metric')).toBe(10);
    expect(fromDisplay(toDisplay(3, 'area', 'imperial'), 'area', 'imperial')).toBeCloseTo(3);
  });
});
