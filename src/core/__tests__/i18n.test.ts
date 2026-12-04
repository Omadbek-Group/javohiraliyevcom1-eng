import { describe, expect, it } from 'vitest';
import { common, defineNamespace, interpolate, translate } from '../i18n';
import { FEATURES } from '../../features/registry';

describe('i18n', () => {
  const ns = defineNamespace('test', {
    uz: { hello: 'Salom, {name}', bricks: { other: '{count} ta gʻisht' }, nested: { deep: 'Chuqur' } },
    ru: { hello: 'Привет, {name}', bricks: { one: '{count} кирпич', few: '{count} кирпича', many: '{count} кирпичей', other: '{count} кирпича' }, nested: { deep: 'Глубоко' } },
    en: { hello: 'Hello, {name}', bricks: { one: '{count} brick', other: '{count} bricks' }, nested: { deep: '' } },
  });

  it('interpolates params', () => {
    expect(translate(ns, 'hello', { name: 'Ali' }, 'uz')).toBe('Salom, Ali');
    expect(interpolate('{a}-{missing}', { a: 1 })).toBe('1-{missing}');
  });
  it('selects plural forms per language', () => {
    expect(translate(ns, 'bricks', { count: 1 }, 'ru')).toBe('1 кирпич');
    expect(translate(ns, 'bricks', { count: 3 }, 'ru')).toBe('3 кирпича');
    expect(translate(ns, 'bricks', { count: 5 }, 'ru')).toBe('5 кирпичей');
    expect(translate(ns, 'bricks', { count: 2 }, 'en')).toBe('2 bricks');
    expect(translate(ns, 'bricks', { count: 2 }, 'uz')).toBe('2 ta gʻisht');
  });
  it('falls back to uz then to the key', () => {
    expect(translate(ns, 'nested.deep', undefined, 'ru')).toBe('Глубоко');
    expect(translate(ns, 'nope.key', undefined, 'en')).toBe('nope.key');
  });
  it('common namespace has no empty strings in any language', () => {
    const walk = (o: unknown, path: string): string[] =>
      typeof o === 'string' ? (o.trim() ? [] : [path]) : Object.entries(o as object).flatMap(([k, v]) => walk(v, `${path}.${k}`));
    for (const lang of ['uz', 'ru', 'en'] as const) expect(walk(common.dicts[lang], lang)).toEqual([]);
  });
  it('every feature declares its namespace', () => {
    for (const f of FEATURES) expect(f.i18n.length).toBeGreaterThan(0);
  });
});
