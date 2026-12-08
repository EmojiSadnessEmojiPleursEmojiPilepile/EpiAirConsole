import { MAX_PLAYERS } from '@capslock/protocol';

// Simulateur de manettes (ADR-0020) : une iframe de la vraie manette par emplacement.
export const SIMULATOR_STORAGE_KEY = 'capslock-console-simulator';
// Même nom que la clé de la manette, suivi de l'emplacement (scopedStorage de la manette).
const CONTROLLER_SESSION_KEY = 'capslock-controller-session';

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function simulatorUrl(code: string, slot: number): string {
  return `/controller/?room=${code}&sim=${slot}`;
}

// Plus petit emplacement libre ; null quand le salon est plein.
export function nextSlot(slots: readonly number[], max = MAX_PLAYERS): number | null {
  for (let slot = 1; slot <= max; slot += 1) {
    if (!slots.includes(slot)) return slot;
  }
  return null;
}

// Les emplacements sont gardés par salon : un rechargement de la console rouvre les mêmes iframes.
export function readSlots(storage: KeyValueStorage, code: string): number[] {
  try {
    const saved = JSON.parse(storage.getItem(SIMULATOR_STORAGE_KEY) ?? 'null') as {
      code?: unknown;
      slots?: unknown;
    } | null;
    if (saved?.code !== code || !Array.isArray(saved.slots)) return [];
    return saved.slots.filter(
      (slot): slot is number => Number.isInteger(slot) && slot >= 1 && slot <= MAX_PLAYERS,
    );
  } catch {
    return [];
  }
}

export function writeSlots(storage: KeyValueStorage, code: string, slots: readonly number[]): void {
  storage.setItem(SIMULATOR_STORAGE_KEY, JSON.stringify({ code, slots }));
}

// Une manette retirée oublie sa session : l'emplacement repart d'un nouveau joueur.
export function forgetSlot(storage: KeyValueStorage, slot: number): void {
  storage.removeItem(`${CONTROLLER_SESSION_KEY}-sim-${slot}`);
}
