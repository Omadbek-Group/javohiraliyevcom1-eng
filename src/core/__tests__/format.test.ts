import { afterEach, describe, expect, it } from 'vitest';
import { __setUzbekIcuForTests, convertFromUZS, formatDate, formatDuration, formatFileSize, formatMoney, formatNumber, formatRelative } from '../format';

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

describe('format without Uzbek ICU data (Android WebView / Chrome)', () => {
  afterEach(() => __setUzbekIcuForTests(null));

  it('keeps Uzbek grouping and decimal comma', () => {
    __setUzbekIcuForTests(false);
    expect(norm(formatNumber(15000000.5, 2, 'uz'))).toBe('15 000 000,5');
    expect(norm(formatMoney(450000000, { lang: 'uz', currency: 'UZS', rates: { USD: null, RUB: null } }))).toBe('450 000 000 soʻm');
  });

  it('writes Uzbek dates by hand', () => {
    __setUzbekIcuForTests(false);
    const d = new Date(2026, 11, 9);
    expect(formatDate(d, 'uz', 'short')).toBe('09.12.2026');
    expect(formatDate(d, 'uz', 'medium')).toBe('9-dek, 2026');
    expect(formatDate(d, 'uz', 'long')).toBe('9-dekabr, 2026');
    expect(formatDate('2026-12-09', 'uz', 'short')).toBe('09.12.2026');
  });

  it('other languages are untouched', () => {
    __setUzbekIcuForTests(false);
    expect(formatNumber(1234.5, 2, 'en')).toBe('1,234.5');
  });
});

