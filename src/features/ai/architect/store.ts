import { createStore, storage } from '../../../core/store';
import type { ArchitectResponse, Concept, HouseStyle } from '../types';

/**
 * Persistence for AI Architect:
 * - the last result (localStorage, so the result route survives navigation and app restarts),
 * - the form draft (module store: survives navigating away within the session).
 */

const RESULT_KEY = 'usta360.ai.architect.v1';

export interface StoredArchitectResult {
  savedAt: number;
  description: string;
  response: ArchitectResponse;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function isConcept(v: unknown): v is Concept {
  if (!v || typeof v !== 'object') return false;
  const c = v as Partial<Concept>;
  return (
    isStr(c.title) && isStr(c.summary) && Array.isArray(c.materials) && Array.isArray(c.palette) && Array.isArray(c.interior_notes) &&
    Array.isArray(c.floors) && c.floors.length > 0 &&
    c.floors.every((f) =>
      f && isNum(f.level) && isNum(f.height) && isNum(f.footprint_width) && isNum(f.footprint_depth) &&
      Array.isArray(f.doors) && Array.isArray(f.windows) && Array.isArray(f.rooms) &&
      f.rooms.every((r) => r && isStr(r.name) && isStr(r.kind) && isNum(r.x) && isNum(r.y) && isNum(r.width) && isNum(r.depth)),
    )
  );
}

/** Validates data read back from storage (it may be from an older app version or corrupted). */
export function sanitizeStoredResult(raw: unknown): StoredArchitectResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<StoredArchitectResult>;
  const res = r.response;
  if (!isNum(r.savedAt) || !isStr(r.description) || !res || !Array.isArray(res.concepts)) return null;
  const concepts = res.concepts.filter(isConcept);
  if (!concepts.length) return null;
  return { savedAt: r.savedAt, description: r.description, response: { concepts, model: isStr(res.model) ? res.model : '', repaired: res.repaired === true } };
}

export const loadArchitectResult = (): StoredArchitectResult | null => sanitizeStoredResult(storage.read<unknown>(RESULT_KEY));

/** Returns false when the device storage refused the write (quota / private mode). */
export const saveArchitectResult = (description: string, response: ArchitectResponse): boolean =>
  storage.write(RESULT_KEY, { savedAt: Date.now(), description, response } satisfies StoredArchitectResult);

export type TriState = 'any' | 'yes' | 'no';

export interface ArchitectDraft {
  description: string;
  area: string;
  floors: 'any' | '1' | '2' | '3';
  rooms: string;
  style: 'any' | HouseStyle;
  garage: TriState;
  balcony: TriState;
  budget: string;
  variants: '2' | '3';
}

export const EMPTY_DRAFT: ArchitectDraft = {
  description: '',
  area: '',
  floors: 'any',
  rooms: '',
  style: 'any',
  garage: 'any',
  balcony: 'any',
  budget: '',
  variants: '3',
};

export const draftStore = createStore<ArchitectDraft>(EMPTY_DRAFT);
