// Couleur du centre de l'avatar pour chaque index `color` du joueur (0 à 7).
export const PLAYER_COLOR_VARIABLES = [
  '--color-blood-red',
  '--color-flame',
  '--color-dull-magenta',
  '--color-poison-violet',
  '--color-ember-red',
  '--color-mist',
  '--color-toxic-green',
  '--color-dried-blood',
] as const;

export function playerColor(index: number): string {
  const variable = PLAYER_COLOR_VARIABLES[index] ?? PLAYER_COLOR_VARIABLES[0];
  return `var(${variable})`;
}
