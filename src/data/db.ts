import { openDB, type DBSchema } from 'idb';
import type { AppSettings, HotpotRecord, PhotoEntry, SauceRecipe, YearGoal } from '../domain/types';

interface MetaRow { key: string; value: unknown }

export interface HotpotDBSchema extends DBSchema {
  records: { key: string; value: HotpotRecord; indexes: { 'by-date': string; 'by-created': number } };
  goals: { key: number; value: YearGoal };
  sauces: { key: string; value: SauceRecipe };
  photos: { key: string; value: PhotoEntry };
  settings: { key: string; value: AppSettings };
  meta: { key: string; value: MetaRow };
}

export const DB_NAME = 'hotpot-log-db';
export const DB_VERSION = 1;

let dbPromise: ReturnType<typeof openDB<HotpotDBSchema>> | null = null;

export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<HotpotDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('records')) {
          const store = db.createObjectStore('records', { keyPath: 'id' });
          store.createIndex('by-date', 'date');
          store.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('goals')) {
          db.createObjectStore('goals', { keyPath: 'year' });
        }
        if (!db.objectStoreNames.contains('sauces')) {
          db.createObjectStore('sauces', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('photos')) {
          db.createObjectStore('photos', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'selectedYear' });
          // 注意：settings 表用 meta 键值存更灵活，下面用 meta 表统一存 settings
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

// 仅供单元测试清理并重置连接
export async function resetDBConnectionForTests(): Promise<void> {
  if (dbPromise) { const db = await dbPromise; db.close(); dbPromise = null; }
}
