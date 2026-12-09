// Couleur de chaque index `color` du joueur (0 à 7).
export const PLAYER_COLOR_VARIABLES = [
  '--player-red',
  '--player-amber',
  '--player-yellow',
  '--player-green',
  '--player-blue',
  '--player-violet',
  '--player-pink',
  '--player-silver',
] as const;

export function playerColor(index: number): string {
  const variable = PLAYER_COLOR_VARIABLES[index] ?? PLAYER_COLOR_VARIABLES[0];
  return `var(${variable})`;
}
