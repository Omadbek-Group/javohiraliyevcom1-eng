import { jsPDF } from 'jspdf';
import writeXlsxFile from 'write-excel-file/browser';
import type { Estimate } from '../../core/db';
import { blobToBase64 } from '../../core/files';
import { translate } from '../../core/i18n';
import { estimateI18n } from './i18n';
import manropeUrl from './pdf/fonts/Manrope-Regular.ttf?url';

const HEADER_KEYS = ['name', 'category', 'quantity', 'unit', 'unitPrice', 'spent', 'total'] as const;
const header = (): string[] => HEADER_KEYS.map((k) => translate(estimateI18n, `export.${k}`));
const rows = (e: Estimate): (string | number)[][] => [header(), ...e.items.map((i) => [i.name,i.category,i.quantity,i.unit,i.unitPrice ?? '',i.spent,i.unitPrice === null ? '' : i.quantity * i.unitPrice])];
export function estimateTotal(e: Estimate): number { return e.items.reduce((s, i) => s + (i.unitPrice === null ? 0 : i.quantity * i.unitPrice), 0); }
export function estimateSpent(e: Estimate): number { return e.items.reduce((s, i) => s + Math.max(0, i.spent), 0); }
export function estimateRemaining(e: Estimate): number | null { return e.plannedBudget === null ? null : e.plannedBudget - estimateSpent(e); }
export function convertUzs(amount: number, currency: 'UZS'|'USD'|'RUB', rates: { USD: number|null; RUB: number|null }): number | null { if (!Number.isFinite(amount)) return null; if (currency === 'UZS') return amount; const rate = rates[currency]; return rate && rate > 0 ? amount / rate : null; }
export async function estimateXlsx(e: Estimate): Promise<Blob> { return writeXlsxFile(rows(e).map((r) => r.map((value) => ({ value })))).toBlob(); }
/** PDF with the embedded Manrope TTF: helvetica has no Cyrillic or Uzbek glyphs. */
export async function estimatePdf(e: Estimate): Promise<Blob> {
  const font = await blobToBase64(await (await fetch(manropeUrl)).blob());
  const pdf = new jsPDF();
  pdf.addFileToVFS('Manrope-Regular.ttf', font);
  pdf.addFont('Manrope-Regular.ttf', 'Manrope', 'normal');
  pdf.setFont('Manrope');
  pdf.setFontSize(16);
  pdf.text(e.title || translate(estimateI18n, 'title'), 14, 18);
  pdf.setFontSize(9);
  let y = 30;
  for (const row of rows(e)) {
    pdf.text(row.map(String).join(' | ').slice(0, 180), 14, y);
    y += 6;
    if (y > 280) { pdf.addPage(); y = 18; }
  }
  pdf.text(`${translate(estimateI18n, 'export.total')}: ${estimateTotal(e)} UZS`, 14, Math.min(y + 4, 290));
  return pdf.output('blob');
}
