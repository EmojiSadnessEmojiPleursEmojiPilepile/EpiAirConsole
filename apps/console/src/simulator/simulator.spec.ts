import { describe, expect, it } from 'vitest';
import {
  SIMULATOR_STORAGE_KEY,
  forgetSlot,
  nextSlot,
  readSlots,
  simulatorUrl,
  writeSlots,
} from './simulator';

function memory() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

describe('simulateur de manettes', () => {
  it("donne l'adresse de la manette simulée", () => {
    expect(simulatorUrl('12345678', 3)).toBe('/controller/?room=12345678&sim=3');
  });

  it('prend le plus petit emplacement libre, sans dépasser 8', () => {
    expect(nextSlot([])).toBe(1);
    expect(nextSlot([1, 2, 4])).toBe(3);
    expect(nextSlot([1, 2, 3, 4, 5, 6, 7, 8])).toBeNull();
  });

  it('garde les emplacements du salon, et seulement de ce salon', () => {
    const storage = memory();
    writeSlots(storage, '12345678', [1, 3]);
    expect(readSlots(storage, '12345678')).toEqual([1, 3]);
    expect(readSlots(storage, '87654321')).toEqual([]);
    storage.setItem(
      SIMULATOR_STORAGE_KEY,
      JSON.stringify({ code: '12345678', slots: [2, 0, 9, 'x'] }),
    );
    expect(readSlots(storage, '12345678')).toEqual([2]);
    storage.setItem(SIMULATOR_STORAGE_KEY, '{abîmé');
    expect(readSlots(storage, '12345678')).toEqual([]);
  });

  it("oublie la session de la manette d'un emplacement retiré", () => {
    const storage = memory();
    storage.setItem('capslock-controller-session-sim-2', '{}');
    storage.setItem('capslock-controller-session-sim-3', '{}');
    forgetSlot(storage, 2);
    expect([...storage.values.keys()]).toEqual(['capslock-controller-session-sim-3']);
  });
});
