import { describe, expect, it } from 'vitest';
import { MemoryStorage } from './fake-socket';
import { SESSION_STORAGE_KEY, clearSession, readSession, writeSession } from './session-storage';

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
