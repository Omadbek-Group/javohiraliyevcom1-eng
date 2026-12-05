import { useCallback, useMemo } from 'react';
import { common, useT, type KeyPath } from '../../../core/i18n';
import { useSettings } from '../../../core/settings';
import { displayUnit, toDisplay } from '../../../core/units';
import { useFormat } from '../../../core/format';
import { libraryI18n } from '../i18n';
import type { uz } from '../locales/uz';

type Key = KeyPath<typeof uz>;

/** Typed access to dynamic catalog keys (`furniture.*`, `materials.*`, `categories.*`, …) + length formatting. */
export function useLibraryText() {
  const t = useT(libraryI18n);
  const tc = useT(common);
  const units = useSettings((s) => s.units);
  const f = useFormat();
  const key = useCallback((k: string) => t(k as Key), [t]);
  const length = useCallback(
    (meters: number, frac = 2) => {
      const unit = displayUnit('length', units);
      return { value: f.number(toDisplay(meters, 'length', units), frac), unit: tc(`unit.${unit}` as Parameters<typeof tc>[0]) };
    },
    [units, f, tc],
  );
  return useMemo(() => ({ t, tc, key, length }), [t, tc, key, length]);
}

/** Lowercase, apostrophe-insensitive form for search (oʻ / o' / o‘ all match). */
export const normalizeSearch = (s: string): string =>
  s.toLocaleLowerCase().replace(/[ʻʼ'‘’`]/g, '').replace(/\s+/g, ' ').trim();
