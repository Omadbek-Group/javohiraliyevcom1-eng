import { estimatesRepo, type Estimate, type EstimateItem } from '../../core/db';
import { uid } from '../../core/geometry';
import { translate } from '../../core/i18n';
import { estimateI18n } from './i18n';
import { materialsRepo } from '../../core/db';

/** Item as produced by calculators / quantities / AI; id is assigned here. */
export type EstimateItemInput = Omit<EstimateItem, 'id' | 'spent'> & { spent?: number };

/**
 * PUBLIC CONTRACT of the estimate feature.
 * Appends items to the most recently updated estimate of the project (or the general one when
 * projectId is null), creating it if needed. Returns the updated estimate.
 */
export async function addToEstimate(projectId: string | null, items: readonly EstimateItemInput[]): Promise<Estimate> {
  const all = projectId
    ? await estimatesRepo.findAll({ where: { index: 'projectId', value: projectId } })
    : await estimatesRepo.findAll({ filter: (e) => e.projectId === null });
  const newItems: EstimateItem[] = items.map((i) => ({ ...i, id: uid('item'), spent: i.spent ?? 0 }));
  const target = all[0];
  if (target) return estimatesRepo.update(target.id, (cur) => ({ items: [...cur.items, ...newItems] }));
  return estimatesRepo.create({ projectId, title: translate(estimateI18n, 'title'), plannedBudget: null, items: newItems });
}

/** Editable money fields of one line. unitPrice null = "not entered" (never stored as a fake 0). */
export type EstimateItemPatch = Partial<Pick<EstimateItem, 'unitPrice' | 'spent'>>;

const isValidMoney = (n: number | null | undefined): boolean => n === undefined || n === null || (Number.isFinite(n) && n >= 0);

export async function updateEstimateItem(estimateId: string, itemId: string, patch: EstimateItemPatch): Promise<Estimate> {
  if (!isValidMoney(patch.unitPrice) || patch.spent === null || !isValidMoney(patch.spent)) throw new Error('invalidValue');
  return estimatesRepo.update(estimateId, (cur) => ({
    items: cur.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
  }));
}

export async function removeEstimateItem(estimateId: string, itemId: string): Promise<Estimate> {
  return estimatesRepo.update(estimateId, (cur) => ({ items: cur.items.filter((item) => item.id !== itemId) }));
}

export async function refreshEstimatePrices(estimateId: string): Promise<Estimate> {
  const estimate = await estimatesRepo.findById(estimateId); if (!estimate) throw new Error('estimateNotFound');
  const materials = await materialsRepo.findAll(); const byId = new Map(materials.map((m) => [m.id, m]));
  return estimatesRepo.update(estimateId, (cur) => ({ items: cur.items.map((item) => { const m = item.materialId ? byId.get(item.materialId) : undefined; return m?.price !== null && m?.price !== undefined ? { ...item, unitPrice: m.price } : item; }) }));
}
