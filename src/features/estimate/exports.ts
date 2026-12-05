import { jsPDF } from 'jspdf';
import writeXlsxFile from 'write-excel-file/browser';
import type { Estimate } from '../../core/db';

const rows = (e: Estimate): (string | number)[][] => [['Nomi','Kategoriya','Miqdor','Birlik','Birlik narxi','Sarflangan','Jami'], ...e.items.map((i) => [i.name,i.category,i.quantity,i.unit,i.unitPrice ?? '',i.spent,i.unitPrice === null ? '' : i.quantity * i.unitPrice])];
export function estimateTotal(e: Estimate): number { return e.items.reduce((s, i) => s + (i.unitPrice === null ? 0 : i.quantity * i.unitPrice), 0); }
export function estimateSpent(e: Estimate): number { return e.items.reduce((s, i) => s + Math.max(0, i.spent), 0); }
export function estimateRemaining(e: Estimate): number | null { return e.plannedBudget === null ? null : e.plannedBudget - estimateSpent(e); }
export function convertUzs(amount: number, currency: 'UZS'|'USD'|'RUB', rates: { USD: number|null; RUB: number|null }): number | null { if (!Number.isFinite(amount)) return null; if (currency === 'UZS') return amount; const rate = rates[currency]; return rate && rate > 0 ? amount / rate : null; }
export async function estimateXlsx(e: Estimate): Promise<Blob> { return writeXlsxFile(rows(e).map((r) => r.map((value) => ({ value, type: typeof value === 'number' ? Number : String }))), { schema: undefined, fileName: `${e.title || 'smeta'}.xlsx` }); }
export function estimatePdf(e: Estimate): Blob { const pdf = new jsPDF(); pdf.setFont('helvetica'); pdf.setFontSize(16); pdf.text(e.title || 'Smeta', 14, 18); pdf.setFontSize(9); let y = 30; for (const row of rows(e)) { pdf.text(row.map(String).join(' | ').slice(0, 180), 14, y); y += 6; if (y > 280) { pdf.addPage(); y = 18; } } pdf.text(`Jami: ${estimateTotal(e)} UZS`, 14, Math.min(y + 4, 290)); return pdf.output('blob'); }
