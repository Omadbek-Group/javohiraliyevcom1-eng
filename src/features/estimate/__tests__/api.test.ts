// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDB, estimatesRepo, materialsRepo } from '../../../core/db';
import { addToEstimate, refreshEstimatePrices, removeEstimateItem, updateEstimateItem } from '../api';
import { estimateSpent, estimateTotal } from '../exports';

async function wipe(): Promise<void> {
  await closeDB();
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('usta360');
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
  });
}

const brick = { category: 'material' as const, name: 'Gʻisht', quantity: 1000, unit: 'pcs', unitPrice: null };

describe('estimate item editing', () => {
  beforeEach(wipe);

  it('sets unit price and spent, totals follow', async () => {
    const e = await addToEstimate(null, [brick]);
    const itemId = e.items[0]!.id;
    const next = await updateEstimateItem(e.id, itemId, { unitPrice: 1200, spent: 500000 });
    expect(next.items[0]).toMatchObject({ unitPrice: 1200, spent: 500000 });
    expect(estimateTotal(next)).toBe(1_200_000);
    expect(estimateSpent(next)).toBe(500000);
  });

  it('clearing the price stores null (never a fake 0)', async () => {
    const e = await addToEstimate(null, [{ ...brick, unitPrice: 900 }]);
    const next = await updateEstimateItem(e.id, e.items[0]!.id, { unitPrice: null });
    expect(next.items[0]!.unitPrice).toBeNull();
  });

  it('rejects negative or non-finite values', async () => {
    const e = await addToEstimate(null, [brick]);
    await expect(updateEstimateItem(e.id, e.items[0]!.id, { unitPrice: -5 })).rejects.toThrow('invalidValue');
    await expect(updateEstimateItem(e.id, e.items[0]!.id, { spent: Number.NaN })).rejects.toThrow('invalidValue');
  });

  it('removes an item', async () => {
    const e = await addToEstimate(null, [brick, { ...brick, name: 'Sement' }]);
    const next = await removeEstimateItem(e.id, e.items[0]!.id);
    expect(next.items.map((i) => i.name)).toEqual(['Sement']);
  });

  it('pulls prices from the user material catalog', async () => {
    const m = await materialsRepo.create({ name: 'Gʻisht', category: 'brick', unit: 'pcs', price: 1100 });
    const e = await addToEstimate(null, [{ ...brick, materialId: m.id }]);
    const next = await refreshEstimatePrices(e.id);
    expect(next.items[0]!.unitPrice).toBe(1100);
    expect((await estimatesRepo.findById(e.id))!.items[0]!.unitPrice).toBe(1100);
  });
});
