/** Pure helpers of the before/after comparison slider (position = share of the width showing "after", 0..1). */

export const KEY_STEP = 0.05;
export const PAGE_STEP = 0.25;

export const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);

/** Pointer x in client coordinates → slider position inside the element's rect. */
export function positionFromPointer(clientX: number, rect: { left: number; width: number }): number {
  if (!(rect.width > 0)) return 0.5;
  return clamp01((clientX - rect.left) / rect.width);
}

/** Keyboard handling (WAI-ARIA slider pattern). Returns null for keys the slider does not handle. */
export function positionFromKey(current: number, key: string): number | null {
  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return clamp01(current - KEY_STEP);
    case 'ArrowRight':
    case 'ArrowUp':
      return clamp01(current + KEY_STEP);
    case 'PageDown':
      return clamp01(current - PAGE_STEP);
    case 'PageUp':
      return clamp01(current + PAGE_STEP);
    case 'Home':
      return 0;
    case 'End':
      return 1;
    default:
      return null;
  }
}

export const toPercent = (v: number): number => Math.round(clamp01(v) * 100);
