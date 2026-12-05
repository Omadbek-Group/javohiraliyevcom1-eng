import type { OpeningKind, OpeningType, Vec2 } from '../../../core/model';

/** Everything the user can select in 2D or 3D. `id` is the element id in the HouseModel. */
export type ElementKind = 'wall' | 'opening' | 'room' | 'stair' | 'balcony' | 'site' | 'fence' | 'furniture' | 'unknown';

export interface Selection {
  kind: ElementKind;
  id: string;
}

export const sameSelection = (a: Selection | null, b: Selection | null): boolean =>
  a === b || (!!a && !!b && a.kind === b.kind && a.id === b.id);

/** Size presets for doors and windows (m). */
export interface OpeningPreset {
  id: string;
  kind: OpeningKind;
  type: OpeningType;
  width: number;
  height: number;
  sillHeight: number;
}

export const OPENING_PRESETS: readonly OpeningPreset[] = [
  { id: 'door-interior', kind: 'door', type: 'single', width: 0.8, height: 2.1, sillHeight: 0 },
  { id: 'door-wide', kind: 'door', type: 'single', width: 0.9, height: 2.1, sillHeight: 0 },
  { id: 'door-entrance', kind: 'door', type: 'entrance', width: 1.0, height: 2.2, sillHeight: 0 },
  { id: 'door-double', kind: 'door', type: 'double', width: 1.4, height: 2.2, sillHeight: 0 },
  { id: 'door-sliding', kind: 'door', type: 'sliding', width: 2.4, height: 2.3, sillHeight: 0 },
  { id: 'door-balcony', kind: 'door', type: 'balcony', width: 0.8, height: 2.2, sillHeight: 0 },
  { id: 'door-garage', kind: 'door', type: 'garage', width: 2.5, height: 2.2, sillHeight: 0 },
  { id: 'window-small', kind: 'window', type: 'casement', width: 0.6, height: 0.6, sillHeight: 1.5 },
  { id: 'window-standard', kind: 'window', type: 'casement', width: 1.2, height: 1.4, sillHeight: 0.9 },
  { id: 'window-wide', kind: 'window', type: 'casement', width: 1.8, height: 1.5, sillHeight: 0.8 },
  { id: 'window-panoramic', kind: 'window', type: 'fixed', width: 2.4, height: 2.2, sillHeight: 0.2 },
];

export const WALL_THICKNESS = { exterior: 0.38, interior: 0.25, partition: 0.12 } as const;

/** Minimum wall length the editors accept (m). */
export const MIN_WALL_LENGTH = 0.2;

export interface PointOnPlan {
  floorId: string;
  point: Vec2;
}
