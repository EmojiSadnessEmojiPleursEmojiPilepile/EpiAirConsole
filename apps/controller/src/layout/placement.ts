import {
  forcedOrientation,
  type Component,
  type Grid,
  type GridRect,
  type Layout,
  type Orientation,
} from '@capslock/protocol';

export interface PlacedComponent {
  component: Component;
  rect: GridRect;
}

export interface Placement {
  orientation: Orientation;
  grid: Grid;
  // Ordre de lecture (ligne, puis colonne) : c'est aussi l'ordre du focus au clavier.
  items: PlacedComponent[];
}

// L'orientation imposée par le jeu ; sinon celle du téléphone (le jeu a alors les deux grilles).
export function chooseOrientation(layout: Layout, screen: Orientation): Orientation {
  return forcedOrientation(layout) ?? screen;
}

export function placeComponents(layout: Layout, screen: Orientation): Placement {
  const orientation = chooseOrientation(layout, screen);
  const grid = layout[orientation]!;
  const items = layout.components
    .map((component) => ({ component, rect: grid.positions[component.id]! }))
    .sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x);
  return { orientation, grid, items };
}

// Les lignes de CSS Grid commencent à 1, les cases du jeu à 0.
export function gridArea(rect: GridRect): string {
  return `${rect.y + 1} / ${rect.x + 1} / span ${rect.h} / span ${rect.w}`;
}
