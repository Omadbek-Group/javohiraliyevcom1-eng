import { useMemo } from 'react';
import { common, LOCALES, translate } from './i18n';
import { getSettings, useSettings, type Currency, type Lang, type Settings } from './settings';

const DASH = '—';
const nfCache = new Map<string, Intl.NumberFormat>();

let uzbekIcu: boolean | null = null;

/**
 * Chromium (so the Android WebView too) ships the "uz" locale without its data: numbers come out
 * as "1,000" and months as "M12". Probed once by formatting a sample, not by supportedLocalesOf (it lies).
 */
function hasUzbekIcu(): boolean {
  if (uzbekIcu === null) {
    const n = new Intl.NumberFormat(LOCALES.uz).format(1000);
    const m = new Intl.DateTimeFormat(LOCALES.uz, { month: 'long' }).format(new Date(2026, 11, 9));
    uzbekIcu = !n.includes(',') && m.toLowerCase().includes('dekabr');
  }
  return uzbekIcu;
}

/** Test hook: force the probe result (null = probe again). */
export function __setUzbekIcuForTests(value: boolean | null): void {
  uzbekIcu = value;
  nfCache.clear();
}

/** Uzbek number style is the same as Russian (1 234 567,89), so ru-RU stands in when uz data is missing. */
const numberLocale = (lang: Lang): string => (lang === 'uz' && !hasUzbekIcu() ? LOCALES.ru : LOCALES[lang]);

function nf(lang: Lang, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${lang}|${JSON.stringify(opts)}`;
  let f = nfCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(numberLocale(lang), opts);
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
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "YYYY-MM-DD" is a calendar day in local time (new Date() would read it as UTC midnight). */
function toDate(d: DateInput): Date {
  if (d instanceof Date) return d;
  const day = typeof d === 'string' ? DAY_RE.exec(d) : null;
  return day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(d);
}

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const UZ_MONTHS_SHORT = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

function uzbekDate(date: Date, style: 'short' | 'medium' | 'long'): string {
  const d = date.getDate();
  const m = date.getMonth();
  const y = date.getFullYear();
  if (style === 'short') return `${String(d).padStart(2, '0')}.${String(m + 1).padStart(2, '0')}.${y}`;
  return `${d}-${(style === 'long' ? UZ_MONTHS : UZ_MONTHS_SHORT)[m]}, ${y}`;
}

export function formatDate(d: DateInput | null | undefined, lang: Lang = getSettings().language, style: 'short' | 'medium' | 'long' = 'medium'): string {
  if (d == null) return DASH;
  const date = toDate(d);
  if (Number.isNaN(date.getTime())) return DASH;
  if (lang === 'uz' && !hasUzbekIcu()) return uzbekDate(date, style);
  if (style === 'short') return date.toLocaleDateString(LOCALES[lang], { day: '2-digit', month: '2-digit', year: 'numeric' });
  return date.toLocaleDateString(LOCALES[lang], { day: 'numeric', month: style === 'long' ? 'long' : 'short', year: 'numeric' });
}

export function formatDateTime(d: DateInput | null | undefined, lang: Lang = getSettings().language): string {
  if (d == null) return DASH;
  const date = toDate(d);
  if (Number.isNaN(date.getTime())) return DASH;
  return `${formatDate(date, lang)}, ${date.toLocaleTimeString(numberLocale(lang), { hour: '2-digit', minute: '2-digit' })}`;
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
