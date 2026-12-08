import { ROOM_CODE_LENGTH, roomCodeSchema } from '@capslock/protocol';

// Le joueur peut saisir le code avec des espaces, comme la console l'affiche.
export function normalizeRoomCode(input: string): string {
  return input.replace(/\D/g, '').slice(0, ROOM_CODE_LENGTH);
}

export function isRoomCode(code: string): boolean {
  return roomCodeSchema.safeParse(code).success;
}

export function roomFromUrl(search: string): string {
  return normalizeRoomCode(new URLSearchParams(search).get('room') ?? '');
}

// Numéro d'emplacement d'une manette simulée : /controller/?room=<code>&sim=<n>.
export function simFromUrl(search: string): number | null {
  const value = new URLSearchParams(search).get('sim');
  if (value === null || !/^\d{1,2}$/.test(value)) return null;
  const slot = Number(value);
  return slot >= 1 ? slot : null;
}
