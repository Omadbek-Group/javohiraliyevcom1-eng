import { jsPDF } from 'jspdf';
import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import type { Estimate, EstimateItem, EstimateItemCategory } from '../../core/db';
import { blobToBase64 } from '../../core/files';
import { formatDate, formatMoney, formatNumber } from '../../core/format';
import { common, translate } from '../../core/i18n';
import { estimateI18n } from './i18n';
import manropeUrl from './pdf/fonts/Manrope-Regular.ttf?url';

export function estimateTotal(e: Estimate): number {
  return e.items.reduce((s, i) => s + (i.unitPrice === null ? 0 : i.quantity * i.unitPrice), 0);
}

export function estimateSpent(e: Estimate): number {
  return e.items.reduce((s, i) => s + Math.max(0, i.spent), 0);
}

export function estimateRemaining(e: Estimate): number | null {
  return e.plannedBudget === null ? null : e.plannedBudget - estimateSpent(e);
}

export function convertUzs(amount: number, currency: 'UZS' | 'USD' | 'RUB', rates: { USD: number | null; RUB: number | null }): number | null {
  if (!Number.isFinite(amount)) return null;
  if (currency === 'UZS') return amount;
  const rate = rates[currency];
  return rate && rate > 0 ? amount / rate : null;
}

const tr = (key: string, params?: Record<string, string | number>): string => translate(estimateI18n, key, params);

/** Items keep either a unit code ("pcs") or text a calculator already translated ("dona"). */
export function unitLabel(unit: string): string {
  const key = `unit.${unit}`;
  const text = translate(common, key);
  return text === key ? unit : text;
}

/** "other" is reserved for plural forms in the i18n engine, so that category is stored under "misc". */
export const categoryLabel = (c: EstimateItemCategory): string => tr(`category.${c === 'other' ? 'misc' : c}`);

const lineTotal = (i: EstimateItem): number | null => (i.unitPrice === null ? null : i.quantity * i.unitPrice);

/* ------------------------------------------------------------------ Excel */

export async function estimateXlsx(e: Estimate): Promise<Blob> {
  const bold = (value: string | number) => ({ value, fontWeight: 'bold' as const });
  const head: Row = ['name', 'category', 'quantity', 'unit', 'unitPrice', 'total', 'spent'].map((k) => bold(tr(`export.${k}`)));
  const body: Row[] = e.items.map((i) => [i.name, categoryLabel(i.category), i.quantity, unitLabel(i.unit), i.unitPrice, lineTotal(i), i.spent]);
  const totals: Row = [bold(tr('export.total')), null, null, null, null, bold(estimateTotal(e)), bold(estimateSpent(e))];
  return writeXlsxFile([head, ...body, totals], { columns: [{ width: 34 }, { width: 14 }, { width: 10 }, { width: 8 }, { width: 14 }, { width: 16 }, { width: 16 }] }).toBlob();
}

/* ------------------------------------------------------------------ PDF */

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 12;
const ROW_PAD = 2.2;
const LINE_H = 4.2;

interface Column {
  title: string;
  width: number;
  align: 'left' | 'right';
  cell: (i: EstimateItem, n: number) => string;
}

function columns(): Column[] {
  const num = (v: number | null) => (v === null ? '—' : formatNumber(v, 2));
  return [
    { title: '№', width: 8, align: 'right', cell: (_i, n) => String(n) },
    { title: tr('export.name'), width: 54, align: 'left', cell: (i) => i.name },
    { title: tr('export.category'), width: 24, align: 'left', cell: (i) => categoryLabel(i.category) },
    { title: tr('export.quantity'), width: 18, align: 'right', cell: (i) => formatNumber(i.quantity, 2) },
    { title: tr('export.unit'), width: 14, align: 'left', cell: (i) => unitLabel(i.unit) },
    { title: tr('export.unitPrice'), width: 22, align: 'right', cell: (i) => num(i.unitPrice) },
    { title: tr('export.total'), width: 24, align: 'right', cell: (i) => num(lineTotal(i)) },
    { title: tr('export.spent'), width: 22, align: 'right', cell: (i) => num(i.spent) },
  ];
}

/** A4 table with the embedded Manrope TTF (Helvetica has no Cyrillic or Uzbek glyphs). */
export async function estimatePdf(e: Estimate): Promise<Blob> {
  const font = await blobToBase64(await (await fetch(manropeUrl)).blob());
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  pdf.addFileToVFS('Manrope-Regular.ttf', font);
  pdf.addFont('Manrope-Regular.ttf', 'Manrope', 'normal');
  pdf.setFont('Manrope');

  const cols = columns();
  let y = MARGIN + 4;

  pdf.setFontSize(16);
  pdf.text(e.title || tr('title'), MARGIN, y);
  y += 6;
  pdf.setFontSize(9);
  pdf.setTextColor(110);
  pdf.text(`${tr('date')}: ${formatDate(Date.now(), undefined, 'short')}`, MARGIN, y);
  pdf.setTextColor(0);
  y += 6;

  const drawRow = (cells: string[], header: boolean): void => {
    const wrapped = cells.map((c, k) => pdf.splitTextToSize(c, (cols[k]?.width ?? 10) - 2 * ROW_PAD) as string[]);
    const h = Math.max(...wrapped.map((w) => w.length)) * LINE_H + 2 * ROW_PAD - 1;
    if (y + h > PAGE_H - MARGIN) {
      pdf.addPage();
      y = MARGIN;
      if (!header) drawRow(cols.map((c) => c.title), true);
    }
    if (header) {
      pdf.setFillColor(238, 241, 246);
      pdf.rect(MARGIN, y, PAGE_W - 2 * MARGIN, h, 'F');
    }
    let x = MARGIN;
    wrapped.forEach((lines, k) => {
      const col = cols[k];
      if (!col) return;
      const tx = col.align === 'right' ? x + col.width - ROW_PAD : x + ROW_PAD;
      pdf.text(lines, tx, y + ROW_PAD + LINE_H - 1.2, { align: col.align });
      x += col.width;
    });
    pdf.setDrawColor(220);
    pdf.line(MARGIN, y + h, PAGE_W - MARGIN, y + h);
    y += h;
  };

  pdf.setFontSize(8.5);
  drawRow(cols.map((c) => c.title), true);
  e.items.forEach((item, idx) => drawRow(cols.map((c) => c.cell(item, idx + 1)), false));

  const summary: [string, string][] = [
    [tr('export.total'), formatMoney(estimateTotal(e), { currency: 'UZS' })],
    [tr('export.spent'), formatMoney(estimateSpent(e), { currency: 'UZS' })],
  ];
  const remaining = estimateRemaining(e);
  if (remaining !== null) summary.push([tr('remaining'), formatMoney(remaining, { currency: 'UZS' })]);

  pdf.setFontSize(10.5);
  if (y + summary.length * 6 + 6 > PAGE_H - MARGIN) {
    pdf.addPage();
    y = MARGIN;
  }
  y += 7;
  for (const [label, value] of summary) {
    pdf.text(`${label}:`, PAGE_W - MARGIN - 70, y);
    pdf.text(value, PAGE_W - MARGIN, y, { align: 'right' });
    y += 6;
  }
  return pdf.output('blob');
}
