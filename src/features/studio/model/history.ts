import type { HouseModel } from '../../../core/model';

/**
 * Undo/redo as an immutable stack of complete models (models are plain JSON and every edit already
 * produces a new object, so structural sharing keeps this cheap). Shared by the 2D and 3D editors.
 */
export interface History {
  readonly past: readonly HouseModel[];
  readonly present: HouseModel;
  readonly future: readonly HouseModel[];
  /** Gesture key of the last commit: commits with the same key (one drag) collapse into one step. */
  readonly lastKey: string | null;
}

export const HISTORY_LIMIT = 80;

export const createHistory = (present: HouseModel): History => ({ past: [], present, future: [], lastKey: null });

/**
 * Records `next` as the new present. With `key` equal to the previous commit's key the present is
 * replaced instead (a continuous drag is a single undo step). Same object → no-op.
 */
export function commit(h: History, next: HouseModel, key: string | null = null): History {
  if (next === h.present) return h;
  if (key !== null && key === h.lastKey) return { ...h, present: next, future: [] };
  const past = [...h.past, h.present];
  return { past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past, present: next, future: [], lastKey: key };
}

export function undo(h: History): History {
  const prev = h.past[h.past.length - 1];
  if (!prev) return h;
  return { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future], lastKey: null };
}

export function redo(h: History): History {
  const next = h.future[0];
  if (!next) return h;
  return { past: [...h.past, h.present], present: next, future: h.future.slice(1), lastKey: null };
}

export const canUndo = (h: History): boolean => h.past.length > 0;
export const canRedo = (h: History): boolean => h.future.length > 0;
