import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import type { StoreMap, StoreName } from './types';

export const DB_NAME = 'usta360';
/** Bump when adding stores/indexes and append a migration below (never edit old ones). */
export const DB_VERSION = 1;

type Idx<K extends string> = { [P in K]: string | number };

export interface UstaDB extends DBSchema {
  projects: { key: string; value: StoreMap['projects']; indexes: Idx<'updatedAt' | 'status'> };
  calculations: { key: string; value: StoreMap['calculations']; indexes: Idx<'projectId' | 'calculatorId' | 'updatedAt'> };
  estimates: { key: string; value: StoreMap['estimates']; indexes: Idx<'projectId' | 'updatedAt'> };
  materials: { key: string; value: StoreMap['materials']; indexes: Idx<'category' | 'updatedAt'> };
  measurements: { key: string; value: StoreMap['measurements']; indexes: Idx<'projectId' | 'updatedAt'> };
  media: { key: string; value: StoreMap['media']; indexes: Idx<'projectId' | 'kind' | 'updatedAt'> };
  stages: { key: string; value: StoreMap['stages']; indexes: Idx<'projectId'> };
  notifications: { key: string; value: StoreMap['notifications']; indexes: Idx<'updatedAt'> };
  profile: { key: string; value: StoreMap['profile'] };
}

export const STORE_NAMES: readonly StoreName[] = [
  'projects', 'calculations', 'estimates', 'materials', 'measurements', 'media', 'stages', 'notifications', 'profile',
];

/** Index names available per store (for Repository.findBy). */
export const INDEXES: { readonly [S in StoreName]: readonly string[] } = {
  projects: ['updatedAt', 'status'],
  calculations: ['projectId', 'calculatorId', 'updatedAt'],
  estimates: ['projectId', 'updatedAt'],
  materials: ['category', 'updatedAt'],
  measurements: ['projectId', 'updatedAt'],
  media: ['projectId', 'kind', 'updatedAt'],
  stages: ['projectId'],
  notifications: ['updatedAt'],
  profile: [],
};

type Tx = IDBPTransaction<UstaDB, StoreNames<UstaDB>[], 'versionchange'>;
type Migration = (db: IDBPDatabase<UstaDB>, tx: Tx) => void;

/** migrations[n] upgrades a database from version n-1 to n. */
const migrations: Record<number, Migration> = {
  1: (db) => {
    for (const name of STORE_NAMES) {
      const store = db.createObjectStore(name as StoreNames<UstaDB>, { keyPath: 'id' });
      for (const index of INDEXES[name]) {
        (store as unknown as { createIndex(name: string, keyPath: string): void }).createIndex(index, index);
      }
    }
  },
};

let dbPromise: Promise<IDBPDatabase<UstaDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<UstaDB>> {
  if (!dbPromise) {
    dbPromise = openDB<UstaDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion, newVersion, tx) {
        for (let v = oldVersion + 1; v <= (newVersion ?? DB_VERSION); v += 1) migrations[v]?.(db, tx);
      },
      blocking() {
        // a newer version is opening in another tab: release so it can upgrade
        void dbPromise?.then((d) => d.close());
        dbPromise = null;
      },
    }).catch((e: unknown) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

/** Test helper: closes and forgets the connection. */
export async function closeDB(): Promise<void> {
  if (!dbPromise) return;
  const db = await dbPromise;
  db.close();
  dbPromise = null;
}
