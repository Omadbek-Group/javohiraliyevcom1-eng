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

export async function refreshEstimatePrices(estimateId: string): Promise<Estimate> {
  const estimate = await estimatesRepo.findById(estimateId); if (!estimate) throw new Error('estimateNotFound');
  const materials = await materialsRepo.findAll(); const byId = new Map(materials.map((m) => [m.id, m]));
  return estimatesRepo.update(estimateId, (cur) => ({ items: cur.items.map((item) => { const m = item.materialId ? byId.get(item.materialId) : undefined; return m?.price !== null && m?.price !== undefined ? { ...item, unitPrice: m.price } : item; }) }));
}
