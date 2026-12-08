import { describe, expect, it } from 'vitest';
import { isRoomCode, normalizeRoomCode, roomFromUrl, simFromUrl } from './room-code';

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

describe('emplacement du simulateur', () => {
  it('lit le numéro de la manette simulée dans l’adresse', () => {
    expect(simFromUrl('?room=12345678&sim=3')).toBe(3);
    expect(simFromUrl('?room=12345678')).toBeNull();
    expect(simFromUrl('?sim=0')).toBeNull();
    expect(simFromUrl('?sim=abc')).toBeNull();
    expect(simFromUrl('?sim=123')).toBeNull();
  });
});
