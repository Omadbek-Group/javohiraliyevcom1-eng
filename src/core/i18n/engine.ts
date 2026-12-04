import { useCallback } from 'react';
import { getSettings, useSettings, type Lang } from '../settings';

/** Plural forms per Intl.PluralRules category. `other` is mandatory. */
export interface PluralForms {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
}

export type Leaf = string | PluralForms;
export interface Messages {
  [key: string]: Leaf | Messages;
}

/** Same keys as the source (uz) dictionary; plural objects may use different categories per language. */
export type Shape<T> = {
  [K in keyof T]: T[K] extends string ? string : T[K] extends PluralForms ? PluralForms : Shape<T[K]>;
};

/** Dot-separated leaf keys of a dictionary, e.g. "brick.result.count". */
export type KeyPath<T> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : T[K] extends PluralForms
      ? K
      : T[K] extends Messages
        ? `${K}.${KeyPath<T[K]>}`
        : never;
}[keyof T & string];

export type Params = Record<string, string | number>;

export interface Namespace<T extends Messages = Messages> {
  readonly ns: string;
  readonly dicts: { readonly uz: T; readonly ru: Shape<T>; readonly en: Shape<T> };
}

export type TFunction<T extends Messages> = (key: KeyPath<T>, params?: Params) => string;

const registry = new Map<string, Namespace>();

/**
 * Declares a translation namespace. `uz` is the source of truth for keys; ru/en must match its shape
 * (TypeScript enforces it). Values: plain strings with `{param}` placeholders, or plural objects
 * `{ one, few, many, other }` chosen by `params.count`.
 */
export function defineNamespace<T extends Messages>(
  ns: string,
  dicts: { uz: T; ru: Shape<T>; en: Shape<T> },
): Namespace<T> {
  const namespace: Namespace<T> = { ns, dicts };
  registry.set(ns, namespace as unknown as Namespace);
  return namespace;
}

export const getNamespace = (ns: string): Namespace | undefined => registry.get(ns);
export const listNamespaces = (): string[] => [...registry.keys()];

const pluralRulesCache = new Map<Lang, Intl.PluralRules>();
function pluralCategory(lang: Lang, count: number): Intl.LDMLPluralRule {
  let rules = pluralRulesCache.get(lang);
  if (!rules) {
    rules = new Intl.PluralRules(lang);
    pluralRulesCache.set(lang, rules);
  }
  return rules.select(count);
}

function lookup(dict: unknown, key: string): Leaf | undefined {
  let node: unknown = dict;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  if (typeof node === 'string') return node;
  if (node && typeof node === 'object' && typeof (node as PluralForms).other === 'string') return node as PluralForms;
  return undefined;
}

export function interpolate(text: string, params?: Params): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) => {
    const v = params[name];
    return v === undefined ? match : String(v);
  });
}

/** Non-React translation. Falls back to uz, then to the key itself (visible, never crashes). */
export function translate(ns: Namespace | string, key: string, params?: Params, lang: Lang = getSettings().language): string {
  const namespace = typeof ns === 'string' ? registry.get(ns) : ns;
  if (!namespace) return key;
  const leaf = lookup(namespace.dicts[lang], key) ?? lookup(namespace.dicts.uz, key);
  if (leaf === undefined) return key;
  if (typeof leaf === 'string') return interpolate(leaf, params);
  const count = typeof params?.count === 'number' ? params.count : Number(params?.count ?? 0);
  const form = leaf[pluralCategory(lang, count)] ?? leaf.other;
  return interpolate(form, params);
}

/** React hook: typed `t` bound to the current language (re-renders on language change). */
export function useT<T extends Messages>(namespace: Namespace<T>): TFunction<T> {
  const lang = useSettings((s) => s.language);
  return useCallback((key: KeyPath<T>, params?: Params) => translate(namespace, key, params, lang), [namespace, lang]);
}

export const useLang = (): Lang => useSettings((s) => s.language);

/** BCP-47 locale for Intl formatting per app language. */
export const LOCALES: Readonly<Record<Lang, string>> = { uz: 'uz-Latn-UZ', ru: 'ru-RU', en: 'en-US' };
