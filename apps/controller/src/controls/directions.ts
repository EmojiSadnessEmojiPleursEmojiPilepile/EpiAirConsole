export type Direction = 'up' | 'down' | 'left' | 'right';

export const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

// Triangle pointé vers la direction, dans un carré de 24 × 24.
export const ARROW_POINTS: Record<Direction, string> = {
  up: '12,4 21,19 3,19',
  down: '3,5 21,5 12,20',
  left: '4,12 19,3 19,21',
  right: '5,3 20,12 5,21',
};

// Axe y vers le bas, comme l'écran : haut = -1.
export const DIRECTION_VECTORS: Record<Direction, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

// Somme des directions tenues, ramenée dans le cercle unité (diagonale ≈ 0,71).
export function vectorOf(directions: Iterable<Direction>): [number, number] {
  let x = 0;
  let y = 0;
  for (const direction of directions) {
    x += DIRECTION_VECTORS[direction][0];
    y += DIRECTION_VECTORS[direction][1];
  }
  const length = Math.hypot(x, y);
  return length > 1 ? [x / length, y / length] : [x, y];
}
