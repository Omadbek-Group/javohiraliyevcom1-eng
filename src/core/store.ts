import { useSyncExternalStore } from 'react';

/**
 * Tiny observable store (no state library). State is replaced immutably on every set().
 * Use `useStore(store, selector)` in components; selectors must return primitives or
 * references that already exist in the state (not new objects) to avoid re-render loops.
 */
export interface Store<T> {
  get(): T;
  set(next: Partial<T> | ((prev: T) => T)): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T extends object>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(next) {
      const value = typeof next === 'function' ? (next as (prev: T) => T)(state) : { ...state, ...next };
      if (Object.is(value, state)) return;
      state = value;
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function useStore<T extends object>(store: Store<T>): T;
export function useStore<T extends object, S>(store: Store<T>, selector: (state: T) => S): S;
export function useStore<T extends object, S>(store: Store<T>, selector?: (state: T) => S): T | S {
  const get = () => (selector ? selector(store.get()) : store.get());
  return useSyncExternalStore(store.subscribe, get, get);
}

/** Safe localStorage access (private mode / blocked storage must never crash the app). */
export const storage = {
  read<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? null : (JSON.parse(raw) as T);
    } catch {
      return null;
    }
  },
  write(key: string, value: unknown): boolean {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      /* storage unavailable — nothing to remove */
    }
  },
};

/** Store persisted to localStorage. `sanitize` validates whatever was stored (may be from an old version). */
export function createPersistedStore<T extends object>(
  key: string,
  defaults: T,
  sanitize: (raw: unknown, defaults: T) => T,
): Store<T> {
  const store = createStore<T>(sanitize(storage.read<unknown>(key), defaults));
  store.subscribe(() => storage.write(key, store.get()));
  return store;
}
