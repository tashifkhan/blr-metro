import { readJson, writeJson } from './webStore';

/**
 * One JSON document per cache key, held in `localStorage`.
 *
 * Native keeps the same documents in SQLite (`offlineStoreRepository.ts`).
 * Both sides expose this shape so the services never branch on platform.
 */
export interface OfflineDocument<T> {
  payload: T;
  savedAt: number;
}

const PREFIX = 'dmrc:offline:';
const memory = new Map<string, OfflineDocument<unknown>>();

// Another tab saved something newer, or cleared everything (a null key).
window.addEventListener?.('storage', ({ key }) => {
  if (key === null) memory.clear();
  else if (key.startsWith(PREFIX)) memory.delete(key.slice(PREFIX.length));
});

export const offlineStore = {
  async get<T>(key: string): Promise<OfflineDocument<T> | null> {
    const cached = memory.get(key) as OfflineDocument<T> | undefined;
    if (cached) return cached;

    const stored = readJson<OfflineDocument<T>>(PREFIX + key);
    if (!stored || typeof stored.savedAt !== 'number' || !('payload' in stored)) {
      return null;
    }
    memory.set(key, stored);
    return stored;
  },

  async put<T>(key: string, payload: T, savedAt: number): Promise<void> {
    const document: OfflineDocument<T> = { payload, savedAt };
    memory.set(key, document);
    writeJson(PREFIX + key, document);
  },
};
