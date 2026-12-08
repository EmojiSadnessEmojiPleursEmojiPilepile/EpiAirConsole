import { idSchema, roomCodeSchema } from '@capslock/protocol';

export const SESSION_STORAGE_KEY = 'capslock-controller-session';

export interface StoredSession {
  code: string;
  sessionToken: string;
}

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function readSession(storage: KeyValueStorage): StoredSession | null {
  try {
    const value = JSON.parse(storage.getItem(SESSION_STORAGE_KEY) ?? 'null') as unknown;
    const session = value as Partial<StoredSession> | null;
    const code = roomCodeSchema.safeParse(session?.code);
    const token = idSchema.safeParse(session?.sessionToken);
    return code.success && token.success ? { code: code.data, sessionToken: token.data } : null;
  } catch {
    return null;
  }
}

export function writeSession(storage: KeyValueStorage, session: StoredSession): void {
  storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(storage: KeyValueStorage): void {
  storage.removeItem(SESSION_STORAGE_KEY);
}

// Les iframes du simulateur partagent sessionStorage : chaque emplacement a ses propres clés.
export function scopedStorage(storage: KeyValueStorage, scope: string): KeyValueStorage {
  const scoped = (key: string) => `${key}-${scope}`;
  return {
    getItem: (key) => storage.getItem(scoped(key)),
    setItem: (key, value) => storage.setItem(scoped(key), value),
    removeItem: (key) => storage.removeItem(scoped(key)),
  };
}
