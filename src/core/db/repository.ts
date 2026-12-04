import { uid } from '../geometry';
import { getDB } from './db';
import type { Entity, StoreMap, StoreName } from './types';

export type CreateInput<T extends Entity> = Omit<T, 'id' | 'createdAt' | 'updatedAt'> & { id?: T['id'] };
export type UpdatePatch<T extends Entity> = Partial<Omit<T, 'id' | 'createdAt'>>;

export class NotFoundError extends Error {
  constructor(store: string, id: string) {
    super(`${store}/${id} not found`);
    this.name = 'NotFoundError';
  }
}

export interface FindOptions<T> {
  /** Indexed equality filter, e.g. { index: 'projectId', value: id }. */
  where?: { index: string; value: string | number };
  /** Extra in-memory filter. */
  filter?: (item: T) => boolean;
  /** Sort by a field; default updatedAt desc. */
  sortBy?: keyof T;
  order?: 'asc' | 'desc';
  limit?: number;
}

type Listener = () => void;

/**
 * Typed repository over one IndexedDB store. All writes stamp timestamps and notify subscribers
 * (useLiveQuery re-runs automatically). Records are returned as fresh objects — treat them as immutable.
 */
export class Repository<S extends StoreName, T extends StoreMap[S] & Entity = StoreMap[S] & Entity> {
  private listeners = new Set<Listener>();

  constructor(readonly store: S) {}

  private emit(): void {
    this.listeners.forEach((l) => l());
  }

  /** Subscribe to any change in this store. Returns unsubscribe. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Alias of subscribe (named "watch" in the contract). */
  watch(listener: Listener): () => void {
    return this.subscribe(listener);
  }

  async findAll(opts: FindOptions<T> = {}): Promise<T[]> {
    const db = await getDB();
    const rows = (
      opts.where
        ? await db.getAllFromIndex(this.store as never, opts.where.index as never, opts.where.value as never)
        : await db.getAll(this.store as never)
    ) as T[];
    const filtered = opts.filter ? rows.filter(opts.filter) : rows;
    const key = (opts.sortBy ?? 'updatedAt') as keyof T;
    const dir = opts.order === 'asc' ? 1 : -1;
    const sorted = [...filtered].sort((a, b) => {
      const av = a[key] as unknown as number | string;
      const bv = b[key] as unknown as number | string;
      return av === bv ? 0 : av > bv ? dir : -dir;
    });
    return opts.limit ? sorted.slice(0, opts.limit) : sorted;
  }

  async findById(id: string): Promise<T | null> {
    const db = await getDB();
    return ((await db.get(this.store as never, id as never)) as T | undefined) ?? null;
  }

  async count(): Promise<number> {
    const db = await getDB();
    return db.count(this.store as never);
  }

  async create(input: CreateInput<T>): Promise<T> {
    const now = Date.now();
    const record = { ...input, id: input.id ?? uid(), createdAt: now, updatedAt: now } as unknown as T;
    const db = await getDB();
    await db.add(this.store as never, record as never);
    this.emit();
    return record;
  }

  /** Insert or fully replace (keeps createdAt when the record exists). */
  async put(record: CreateInput<T> & { id: string }): Promise<T> {
    const db = await getDB();
    const existing = (await db.get(this.store as never, record.id as never)) as T | undefined;
    const now = Date.now();
    const next = { ...record, createdAt: existing?.createdAt ?? now, updatedAt: now } as unknown as T;
    await db.put(this.store as never, next as never);
    this.emit();
    return next;
  }

  /** Immutable merge update. Throws NotFoundError when missing. */
  async update(id: string, patch: UpdatePatch<T> | ((current: T) => UpdatePatch<T>)): Promise<T> {
    const db = await getDB();
    const tx = db.transaction(this.store as never, 'readwrite');
    const current = (await tx.store.get(id as never)) as T | undefined;
    if (!current) {
      tx.done.catch(() => undefined); // abort below rejects tx.done; the NotFoundError is what callers see
      tx.abort();
      throw new NotFoundError(this.store, id);
    }
    const p = typeof patch === 'function' ? patch(current) : patch;
    const next = { ...current, ...p, id: current.id, createdAt: current.createdAt, updatedAt: Date.now() } as T;
    await tx.store.put(next as never);
    await tx.done;
    this.emit();
    return next;
  }

  async delete(id: string): Promise<void> {
    const db = await getDB();
    await db.delete(this.store as never, id as never);
    this.emit();
  }

  /** Deletes every record matching an index value (e.g. all stages of a project). */
  async deleteWhere(index: string, value: string | number): Promise<number> {
    const db = await getDB();
    const tx = db.transaction(this.store as never, 'readwrite');
    const keys = await tx.store.index(index as never).getAllKeys(value as never);
    await Promise.all(keys.map((k) => tx.store.delete(k)));
    await tx.done;
    if (keys.length) this.emit();
    return keys.length;
  }

  /** Notifies subscribers after out-of-band writes (backup restore). */
  notify(): void {
    this.emit();
  }
}
