import type { ProjectType } from '../../../core/db';
import type { IconName } from '../../../core/icons';
import { validateNumber, validateText, type ValidationError } from '../../../core/validation';

export const PROJECT_TYPES: readonly ProjectType[] = ['house', 'apartment', 'outbuilding', 'yard'];

export const PROJECT_TYPE_ICON: Readonly<Record<ProjectType, IconName>> = {
  house: 'home',
  apartment: 'building',
  outbuilding: 'warehouse',
  yard: 'yard',
};

/** Floors a user may enter per type (a yard project is a single ground level). */
export const FLOOR_LIMITS: Readonly<Record<ProjectType, { min: number; max: number }>> = {
  house: { min: 1, max: 3 },
  apartment: { min: 1, max: 3 },
  outbuilding: { min: 1, max: 3 },
  yard: { min: 1, max: 1 },
};

export const NAME_MAX = 80;
export const ADDRESS_MAX = 160;
export const AREA_MAX_M2 = 100_000;
export const BUDGET_MAX_UZS = 1e13;

export const isProjectType = (v: unknown): v is ProjectType => typeof v === 'string' && (PROJECT_TYPES as readonly string[]).includes(v);

export interface DetailsDraft {
  name: string;
  area: string;
  floors: string;
  address: string;
}

export interface ValidDetails {
  name: string;
  totalArea: number;
  floorsCount: number;
  address: string | undefined;
}

export type DetailsErrors = Partial<Record<keyof DetailsDraft, ValidationError>>;

export type DetailsResult = { ok: true; value: ValidDetails } | { ok: false; errors: DetailsErrors };

/** Validates step 2 of the wizard. Area must be > 0 (m²), floors an integer within the type's limits. */
export function validateDetails(type: ProjectType, draft: DetailsDraft): DetailsResult {
  const errors: DetailsErrors = {};
  const nameError = validateText(draft.name, { max: NAME_MAX });
  if (nameError) errors.name = nameError;

  const area = validateNumber(draft.area, { allowZero: false, max: AREA_MAX_M2 });
  if (!area.ok) errors.area = area.error;

  const limits = FLOOR_LIMITS[type];
  const floors = validateNumber(draft.floors, { integer: true, allowZero: false, min: limits.min, max: limits.max });
  if (!floors.ok) errors.floors = floors.error;

  const addressError = validateText(draft.address, { required: false, max: ADDRESS_MAX });
  if (addressError) errors.address = addressError;

  if (Object.keys(errors).length > 0 || !area.ok || !floors.ok) return { ok: false, errors };
  const address = draft.address.trim();
  return {
    ok: true,
    value: { name: draft.name.trim(), totalArea: area.value, floorsCount: floors.value, address: address || undefined },
  };
}
