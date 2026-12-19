import { DataError, STORAGE_FULL_MESSAGE, isQuotaError } from './errors';
import type { Persistence } from './types';

/**
 * A small key/value adapter over localStorage that never throws on read, reports a blocked storage up front, and
 * turns quota failures into DataError('storage-full'). When storage is blocked it falls back to memory, so the demo
 * still works for the current tab.
 */
export interface KeyValueStore {
  readonly persistence: Persistence;
  read(key: string): string | null;
  /** Throws DataError('storage-full') when the browser refuses the write. */
  write(key: string, value: string): void;
  remove(key: string): void;
  /** Approximate bytes used by this app's keys. */
  usage(prefix: string): number;
}

const PROBE_KEY = 'stride-admin-demo:probe';

export const BLOCKED_MESSAGE =
  'This browser is blocking site storage (for example in strict privacy mode), so demo changes will be lost when you reload or close this tab.';

function memoryStore(issue: string): KeyValueStore {
  const map = new Map<string, string>();
  return {
    persistence: { mode: 'memory', issue },
    read: (key) => map.get(key) ?? null,
    write: (key, value) => void map.set(key, value),
    remove: (key) => void map.delete(key),
    usage: (prefix) => [...map].reduce((n, [k, v]) => (k.startsWith(prefix) ? n + (k.length + v.length) * 2 : n), 0),
  };
}

export function createBrowserStore(): KeyValueStore {
  let storage: Storage;
  try {
    storage = window.localStorage;
    storage.setItem(PROBE_KEY, '1');
    storage.removeItem(PROBE_KEY);
  } catch (error) {
    // A full storage still allows reads; anything else (SecurityError, disabled storage) means blocked.
    if (isQuotaError(error)) {
      try {
        storage = window.localStorage;
      } catch {
        return memoryStore(BLOCKED_MESSAGE);
      }
    } else {
      return memoryStore(BLOCKED_MESSAGE);
    }
  }
  return {
    persistence: { mode: 'browser' },
    read(key) {
      try {
        return storage.getItem(key);
      } catch {
        return null;
      }
    },
    write(key, value) {
      try {
        storage.setItem(key, value);
      } catch (error) {
        if (isQuotaError(error)) throw new DataError('storage-full', STORAGE_FULL_MESSAGE);
        throw new DataError('storage-unavailable', 'Browser storage refused the change. It was not saved.');
      }
    },
    remove(key) {
      try {
        storage.removeItem(key);
      } catch {
        /* ignore */
      }
    },
    usage(prefix) {
      let total = 0;
      try {
        for (let i = 0; i < storage.length; i += 1) {
          const key = storage.key(i);
          if (key?.startsWith(prefix)) total += (key.length + (storage.getItem(key)?.length ?? 0)) * 2;
        }
      } catch {
        /* ignore */
      }
      return total;
    },
  };
}
