import { describe, expect, it } from 'vitest';
import { convertFromUZS, formatDuration, formatFileSize, formatMoney, formatNumber, formatRelative } from '../format';

const norm = (s: string) => s.replace(/[  ]/g, ' ');

describe('format', () => {
  it('formats numbers with locale separators', () => {
    expect(norm(formatNumber(1234567.891, 2, 'ru'))).toBe('1 234 567,89');
    expect(formatNumber(1234567.891, 2, 'en')).toBe('1,234,567.89');
    expect(formatNumber(Number.NaN, 2, 'en')).toBe('—');
  });
  it('formats so\'m and converts only with a user rate', () => {
    expect(norm(formatMoney(1250000, { lang: 'uz', currency: 'UZS', rates: { USD: null, RUB: null } }))).toMatch(/^1 250 000 soʻm$/);
    expect(norm(formatMoney(1250000, { lang: 'uz', currency: 'USD', rates: { USD: null, RUB: null } }))).toMatch(/soʻm$/);
    expect(formatMoney(125000, { lang: 'en', currency: 'USD', rates: { USD: 12500, RUB: null } })).toBe('$10.00');
    expect(convertFromUZS(100, 'RUB', { USD: null, RUB: 0 })).toBeNull();
  });
  it('formats sizes, durations and relative time', () => {
    expect(formatFileSize(182 * 1024 * 1024, 'en')).toBe('182 MB');
    expect(formatDuration(88)).toBe('01:28');
    expect(formatDuration(3725)).toBe('1:02:05');
    const now = Date.now();
    expect(formatRelative(now - 5 * 60_000, 'en', now)).toBe('5 minutes ago');
    expect(formatRelative(now - 10_000, 'uz', now)).toBe('hozirgina');
  });
});
