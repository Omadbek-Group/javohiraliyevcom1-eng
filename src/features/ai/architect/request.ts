import type { Lang } from '../../../core/settings';
import { validateNumber, type ValidationError } from '../../../core/validation';
import { MAX_DESCRIPTION, MIN_DESCRIPTION, type ArchitectHints, type ArchitectRequest } from '../types';
import type { ArchitectDraft, TriState } from './store';

/** Form draft → validated /api/ai/architect request (limits mirror backend ArchitectHints). */

export const AREA_MIN = 25;
export const AREA_MAX = 2000;
export const ROOMS_MAX = 20;
export const BUDGET_MAX = 1e13;

export type DraftField = 'description' | 'area' | 'rooms' | 'budget';
export type DraftErrors = Partial<Record<DraftField, ValidationError>>;

export type DraftResult = { ok: true; request: ArchitectRequest } | { ok: false; errors: DraftErrors };

const tri = (v: TriState): boolean | undefined => (v === 'any' ? undefined : v === 'yes');

export function draftToRequest(d: ArchitectDraft, language: Lang): DraftResult {
  const errors: DraftErrors = {};
  const description = d.description.trim();
  if (!description) errors.description = { code: 'required' };
  else if (description.length < MIN_DESCRIPTION) errors.description = { code: 'min', params: { min: MIN_DESCRIPTION } };
  else if (description.length > MAX_DESCRIPTION) errors.description = { code: 'tooLong', params: { max: MAX_DESCRIPTION } };

  const area = validateNumber(d.area, { required: false, min: AREA_MIN, max: AREA_MAX });
  if (!area.ok) errors.area = area.error;
  const rooms = validateNumber(d.rooms, { required: false, integer: true, allowZero: false, max: ROOMS_MAX });
  if (!rooms.ok) errors.rooms = rooms.error;
  const budget = validateNumber(d.budget, { required: false, allowZero: false, max: BUDGET_MAX });
  if (!budget.ok) errors.budget = budget.error;

  if (Object.keys(errors).length || !area.ok || !rooms.ok || !budget.ok) return { ok: false, errors };

  const hints: ArchitectHints = {};
  if (area.value !== null) hints.area_m2 = area.value;
  if (d.floors !== 'any') hints.floors = Number(d.floors);
  if (rooms.value !== null) hints.rooms = rooms.value;
  if (d.style !== 'any') hints.style = d.style;
  const garage = tri(d.garage);
  if (garage !== undefined) hints.garage = garage;
  const balcony = tri(d.balcony);
  if (balcony !== undefined) hints.balcony = balcony;
  if (budget.value !== null) hints.budget_uzs = budget.value;

  return { ok: true, request: { description, language, hints, variants: d.variants === '2' ? 2 : 3 } };
}
