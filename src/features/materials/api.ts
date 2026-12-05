import { materialsRepo, type Material, type MaterialCategory } from '../../core/db';
import { uid } from '../../core/geometry';

export interface MaterialInput { name: string; category: MaterialCategory; unit: string; price: number | null; size?: string; manufacturer?: string; seller?: string; photoMediaId?: string | null; notes?: string }
const clean = (v: string | undefined): string | undefined => { const s = v?.trim(); return s || undefined; };
export function validateMaterialInput(input: MaterialInput): string | null {
  if (!input.name.trim() || !input.unit.trim()) return 'nameAndUnitRequired';
  if (input.price !== null && (!Number.isFinite(input.price) || input.price < 0)) return 'invalidPrice';
  return null;
}
export async function createMaterial(input: MaterialInput): Promise<Material> {
  const error = validateMaterialInput(input); if (error) throw new Error(error);
  return materialsRepo.create({ id: uid('material'), name: input.name.trim(), category: input.category, unit: input.unit.trim(), price: input.price, size: clean(input.size), manufacturer: clean(input.manufacturer), seller: clean(input.seller), priceUpdatedAt: input.price === null ? null : Date.now(), photoMediaId: input.photoMediaId ?? null, notes: clean(input.notes) });
}
export async function updateMaterial(id: string, input: MaterialInput): Promise<Material> {
  const error = validateMaterialInput(input); if (error) throw new Error(error);
  return materialsRepo.update(id, { name: input.name.trim(), category: input.category, unit: input.unit.trim(), price: input.price, size: clean(input.size), manufacturer: clean(input.manufacturer), seller: clean(input.seller), priceUpdatedAt: input.price === null ? null : Date.now(), photoMediaId: input.photoMediaId ?? null, notes: clean(input.notes) });
}
export async function deleteMaterial(id: string): Promise<void> { await materialsRepo.delete(id); }
export async function searchMaterials(query = '', category?: MaterialCategory): Promise<Material[]> {
  const q = query.trim().toLocaleLowerCase(); return materialsRepo.findAll({ filter: (m) => (!category || m.category === category) && (!q || [m.name,m.manufacturer,m.seller,m.size].some((v) => v?.toLocaleLowerCase().includes(q))) });
}
