import { useMemo } from 'react';
import { common, LOCALES, translate } from './i18n';
import { getSettings, useSettings, type Currency, type Lang, type Settings } from './settings';

const DASH = '—';
const nfCache = new Map<string, Intl.NumberFormat>();

function nf(lang: Lang, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${lang}|${JSON.stringify(opts)}`;
  let f = nfCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALES[lang], opts);
    nfCache.set(key, f);
  }
  return f;
}

const valid = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/** 1234567.891 → "1 234 567,89" (uz/ru) / "1,234,567.89" (en). Non-finite → "—". */
export function formatNumber(n: number | null | undefined, maxFrac = 2, lang: Lang = getSettings().language, minFrac = 0): string {
  if (!valid(n)) return DASH;
  return nf(lang, { maximumFractionDigits: maxFrac, minimumFractionDigits: Math.min(minFrac, maxFrac) }).format(n);
}

export const formatInteger = (n: number | null | undefined, lang?: Lang): string => formatNumber(n, 0, lang);

export function formatPercent(fraction: number | null | undefined, maxFrac = 0, lang: Lang = getSettings().language): string {
  if (!valid(fraction)) return DASH;
  return nf(lang, { style: 'percent', maximumFractionDigits: maxFrac }).format(fraction);
}

/** UZS → display currency using the USER-ENTERED rate. Returns null when the rate is missing. */
export function convertFromUZS(uzs: number, currency: Currency, rates: Settings['rates']): number | null {
  if (currency === 'UZS') return uzs;
  const rate = rates[currency];
  return rate && rate > 0 ? uzs / rate : null;
}

export interface MoneyOptions {
  lang?: Lang;
  currency?: Currency;
  rates?: Settings['rates'];
}

/**
 * Formats an amount stored in UZS in the user's display currency.
 * Falls back to so'm when the user has not entered an exchange rate (never invents one).
 */
export function formatMoney(uzs: number | null | undefined, opts: MoneyOptions = {}): string {
  const s = getSettings();
  const lang = opts.lang ?? s.language;
  const currency = opts.currency ?? s.currency;
  if (!valid(uzs)) return DASH;
  const converted = convertFromUZS(uzs, currency, opts.rates ?? s.rates);
  if (currency !== 'UZS' && converted !== null) {
    return nf(lang, { style: 'currency', currency, maximumFractionDigits: 2 }).format(converted);
  }
  return `${formatNumber(Math.round(uzs), 0, lang)} ${translate(common, 'currency.UZS', undefined, lang)}`;
}

type DateInput = number | string | Date;
const toDate = (d: DateInput): Date => (d instanceof Date ? d : new Date(d));

export function formatDate(d: DateInput | null | undefined, lang: Lang = getSettings().language, style: 'short' | 'medium' | 'long' = 'medium'): string {
  if (d == null) return DASH;
  const date = toDate(d);
  if (Number.isNaN(date.getTime())) return DASH;
  if (style === 'short') return date.toLocaleDateString(LOCALES[lang], { day: '2-digit', month: '2-digit', year: 'numeric' });
  return date.toLocaleDateString(LOCALES[lang], { day: 'numeric', month: style === 'long' ? 'long' : 'short', year: 'numeric' });
}

export function formatDateTime(d: DateInput | null | undefined, lang: Lang = getSettings().language): string {
  if (d == null) return DASH;
  const date = toDate(d);
  if (Number.isNaN(date.getTime())) return DASH;
  return `${formatDate(date, lang)}, ${date.toLocaleTimeString(LOCALES[lang], { hour: '2-digit', minute: '2-digit' })}`;
}

/** "hozirgina" / "5 daqiqa oldin" … then a plain date after a week. */
export function formatRelative(d: DateInput, lang: Lang = getSettings().language, now = Date.now()): string {
  const date = toDate(d);
  const diffSec = Math.max(0, (now - date.getTime()) / 1000);
  if (diffSec < 60) return translate(common, 'time.justNow', undefined, lang);
  if (diffSec < 3600) return translate(common, 'time.minutesAgo', { count: Math.floor(diffSec / 60) }, lang);
  if (diffSec < 86400) return translate(common, 'time.hoursAgo', { count: Math.floor(diffSec / 3600) }, lang);
  if (diffSec < 7 * 86400) return translate(common, 'time.daysAgo', { count: Math.floor(diffSec / 86400) }, lang);
  return formatDate(date, lang);
}

export function formatFileSize(bytes: number | null | undefined, lang: Lang = getSettings().language): string {
  if (!valid(bytes) || bytes < 0) return DASH;
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${formatNumber(v, i === 0 ? 0 : 1, lang)} ${units[i]}`;
}

/** 88 → "01:28", 3725 → "1:02:05". */
export function formatDuration(totalSec: number | null | undefined): string {
  if (!valid(totalSec) || totalSec < 0) return DASH;
  const s = Math.floor(totalSec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (x: number) => String(x).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** Formatting bound to the current language / currency; re-renders when they change. */
export function useFormat() {
  const lang = useSettings((s) => s.language);
  const currency = useSettings((s) => s.currency);
  const rates = useSettings((s) => s.rates);
  return useMemo(
    () => ({
      number: (n: number | null | undefined, maxFrac = 2, minFrac = 0) => formatNumber(n, maxFrac, lang, minFrac),
      integer: (n: number | null | undefined) => formatNumber(n, 0, lang),
      percent: (f: number | null | undefined, maxFrac = 0) => formatPercent(f, maxFrac, lang),
      money: (uzs: number | null | undefined) => formatMoney(uzs, { lang, currency, rates }),
      date: (d: DateInput | null | undefined, style: 'short' | 'medium' | 'long' = 'medium') => formatDate(d, lang, style),
      dateTime: (d: DateInput | null | undefined) => formatDateTime(d, lang),
      relative: (d: DateInput) => formatRelative(d, lang),
      fileSize: (b: number | null | undefined) => formatFileSize(b, lang),
      duration: formatDuration,
    }),
    [lang, currency, rates],
  );
}
