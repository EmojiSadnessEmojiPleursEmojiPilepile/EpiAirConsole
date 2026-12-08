import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './fake-socket';
import {
  SESSION_STORAGE_KEY,
  clearSession,
  readSession,
  scopedStorage,
  writeSession,
} from './session-storage';

describe('jeton de session', () => {
  it('relit la session rangée', () => {
    const storage = new MemoryStorage();
    writeSession(storage, { code: '12345678', sessionToken: 'token-1' });
    expect(readSession(storage)).toEqual({ code: '12345678', sessionToken: 'token-1' });
  });

  it("renvoie null quand aucune session n'est rangée", () => {
    expect(readSession(new MemoryStorage())).toBeNull();
  });

  it('ignore une valeur abîmée', () => {
    const storage = new MemoryStorage();
    storage.setItem(SESSION_STORAGE_KEY, '{pas du json');
    expect(readSession(storage)).toBeNull();
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ code: '12', sessionToken: 'x' }));
    expect(readSession(storage)).toBeNull();
  });

  it('efface la session', () => {
    const storage = new MemoryStorage();
    writeSession(storage, { code: '12345678', sessionToken: 'token-1' });
    clearSession(storage);
    expect(readSession(storage)).toBeNull();
  });
});

describe('clés du simulateur', () => {
  it('range la session de chaque manette simulée sous sa propre clé', () => {
    const shared = new MemoryStorage();
    const first = scopedStorage(shared, 'sim-1');
    const second = scopedStorage(shared, 'sim-2');
    writeSession(first, { code: '12345678', sessionToken: 'token-1' });
    writeSession(second, { code: '12345678', sessionToken: 'token-2' });
    expect([...shared.items.keys()]).toEqual([
      `${SESSION_STORAGE_KEY}-sim-1`,
      `${SESSION_STORAGE_KEY}-sim-2`,
    ]);
    expect(readSession(first)?.sessionToken).toBe('token-1');
    clearSession(first);
    expect(readSession(first)).toBeNull();
    expect(readSession(second)?.sessionToken).toBe('token-2');
  });
});
