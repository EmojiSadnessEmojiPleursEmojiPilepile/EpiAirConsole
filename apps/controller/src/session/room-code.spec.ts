import { describe, expect, it } from 'vitest';
import { isRoomCode, normalizeRoomCode, roomFromUrl } from './room-code';

describe('code du salon', () => {
  it('retire les espaces et les autres caractères', () => {
    expect(normalizeRoomCode(' 1234 5678 ')).toBe('12345678');
    expect(normalizeRoomCode('12-34-56-78-99')).toBe('12345678');
  });

  it('accepte seulement 8 chiffres', () => {
    expect(isRoomCode('12345678')).toBe(true);
    expect(isRoomCode('1234567')).toBe(false);
  });

  it('lit le paramètre room de l’adresse', () => {
    expect(roomFromUrl('?room=12345678')).toBe('12345678');
    expect(roomFromUrl('')).toBe('');
  });
});
