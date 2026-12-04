import { describe, expect, it } from 'vitest';
import { parseDecimal, safeDivide, validateNumber, validatePhoneUz, validateUrl } from '../validation';

describe('validation', () => {
  it('parses decimal comma, point and spaces', () => {
    expect(parseDecimal('1,5')).toBe(1.5);
    expect(parseDecimal('1 250,75')).toBe(1250.75);
    expect(parseDecimal('3.')).toBe(3);
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('abc')).toBeNull();
    expect(parseDecimal('1,2,3')).toBeNull();
    expect(parseDecimal(Number.NaN)).toBeNull();
  });
  it('validates rules', () => {
    expect(validateNumber('')).toEqual({ ok: false, error: { code: 'required' } });
    expect(validateNumber('x')).toEqual({ ok: false, error: { code: 'nan' } });
    expect(validateNumber('-1')).toEqual({ ok: false, error: { code: 'negative' } });
    expect(validateNumber('0', { allowZero: false })).toEqual({ ok: false, error: { code: 'zero' } });
    expect(validateNumber('2.5', { integer: true })).toEqual({ ok: false, error: { code: 'integer' } });
    expect(validateNumber('5', { max: 3 })).toEqual({ ok: false, error: { code: 'max', params: { max: 3 } } });
    expect(validateNumber('2,5')).toEqual({ ok: true, value: 2.5 });
    expect(validateNumber('', { required: false })).toEqual({ ok: true, value: null });
  });
  it('divides safely', () => {
    expect(safeDivide(1, 0)).toBeNull();
    expect(safeDivide(6, 3)).toBe(2);
    expect(safeDivide(Number.NaN, 2)).toBeNull();
  });
  it('validates urls and phones', () => {
    expect(validateUrl('https://api.example.uz')).toBeNull();
    expect(validateUrl('ftp://x')).toEqual({ code: 'invalidUrl' });
    expect(validatePhoneUz('+998 90 123 45 67')).toBeNull();
    expect(validatePhoneUz('12345')).toEqual({ code: 'invalidPhone' });
  });
});
