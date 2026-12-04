import { common, translate, type Params } from './i18n';

export type ValidationCode = 'required' | 'nan' | 'negative' | 'zero' | 'min' | 'max' | 'integer' | 'tooLong' | 'invalidUrl' | 'invalidPhone';

export interface ValidationError {
  code: ValidationCode;
  params?: Params;
}

export type ParseResult = { ok: true; value: number } | { ok: false; error: ValidationError };

export interface NumberRules {
  required?: boolean; // default true
  allowNegative?: boolean; // default false
  allowZero?: boolean; // default true
  integer?: boolean;
  min?: number;
  max?: number;
}

/**
 * Parses user input: accepts decimal comma or point, spaces / NBSP as thousands separators.
 * "1 250,5" → 1250.5. Returns null for empty or malformed input (never NaN).
 */
export function parseDecimal(input: string | number | null | undefined): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (input == null) return null;
  const s = String(input).trim().replace(/[\s  ]/g, '').replace(',', '.');
  if (s === '' || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export type OptionalParseResult = { ok: true; value: number | null } | { ok: false; error: ValidationError };

/** Validates raw NumberField text. With `required: false`, empty input is valid and yields `value: null`. */
export function validateNumber(raw: string | number | null | undefined, rules?: NumberRules & { required?: true }): ParseResult;
export function validateNumber(raw: string | number | null | undefined, rules: NumberRules & { required: false }): OptionalParseResult;
export function validateNumber(raw: string | number | null | undefined, rules: NumberRules = {}): OptionalParseResult {
  const { required = true, allowNegative = false, allowZero = true, integer = false, min, max } = rules;
  const empty = raw == null || String(raw).trim() === '';
  if (empty) return required ? { ok: false, error: { code: 'required' } } : { ok: true, value: null };
  const n = parseDecimal(raw);
  if (n === null) return { ok: false, error: { code: 'nan' } };
  if (!allowNegative && n < 0) return { ok: false, error: { code: 'negative' } };
  if (!allowZero && n === 0) return { ok: false, error: { code: 'zero' } };
  if (integer && !Number.isInteger(n)) return { ok: false, error: { code: 'integer' } };
  if (min !== undefined && n < min) return { ok: false, error: { code: 'min', params: { min } } };
  if (max !== undefined && n > max) return { ok: false, error: { code: 'max', params: { max } } };
  return { ok: true, value: n };
}

/** Division that never yields Infinity/NaN: returns null when the divisor is 0 or inputs are not finite. */
export function safeDivide(a: number, b: number): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  const r = a / b;
  return Number.isFinite(r) ? r : null;
}

export function validateUrl(raw: string): ValidationError | null {
  const s = raw.trim();
  if (!s) return { code: 'required' };
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:' ? null : { code: 'invalidUrl' };
  } catch {
    return { code: 'invalidUrl' };
  }
}

export function validateText(raw: string, { required = true, max = 200 }: { required?: boolean; max?: number } = {}): ValidationError | null {
  const s = raw.trim();
  if (!s) return required ? { code: 'required' } : null;
  return s.length > max ? { code: 'tooLong', params: { max } } : null;
}

/** Uzbek phone: +998 and 9 digits. */
export function validatePhoneUz(raw: string): ValidationError | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return { code: 'required' };
  return /^(998)?\d{9}$/.test(digits) ? null : { code: 'invalidPhone' };
}

/** Localized message for a validation error (uses the common namespace). */
export const validationMessage = (e: ValidationError | null | undefined): string | undefined =>
  e ? translate(common, `validation.${e.code}`, e.params) : undefined;
