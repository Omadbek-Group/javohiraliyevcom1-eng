// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { getFurnitureCatalog, getMaterialCatalog } from '../api';
import { FURNITURE_CATEGORIES } from '../furniture/catalog';
import { ASSIGNMENT_TARGETS } from '../placement';
import { en } from '../locales/en';
import { ru } from '../locales/ru';
import { uz } from '../locales/uz';

const LOCALES = { uz, ru, en } as const;

function lookup(messages: object, path: string): unknown {
  return path.split('.').reduce<unknown>((node, k) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[k] : undefined), messages);
}

function strings(node: unknown): string[] {
  if (typeof node === 'string') return [node];
  if (node && typeof node === 'object') return Object.values(node).flatMap(strings);
  return [];
}

describe('library i18n', () => {
  const keys = [
    ...getFurnitureCatalog().map((c) => c.nameKey),
    ...getMaterialCatalog().map((m) => m.nameKey),
    ...FURNITURE_CATEGORIES.map((c) => `categories.${c}`),
    ...[...new Set(getMaterialCatalog().map((m) => m.kind))].map((k) => `kinds.${k}`),
    ...[...new Set(getMaterialCatalog().flatMap((m) => m.surfaces))].map((s) => `surfaces.${s}`),
    ...ASSIGNMENT_TARGETS.map((t) => `targets.${t}`),
  ];

  for (const [lang, messages] of Object.entries(LOCALES)) {
    it(`resolves every catalog key in ${lang}`, () => {
      const missing = keys.filter((k) => typeof lookup(messages, k) !== 'string' || !(lookup(messages, k) as string).trim());
      expect(missing).toEqual([]);
    });
  }

  it('uses ʻ/ʼ instead of ASCII apostrophes in Uzbek', () => {
    expect(strings(uz).filter((s) => /['`‘’]/.test(s))).toEqual([]);
  });
});
