import {
  layoutSchema,
  type Component,
  type Grid,
  type GridRect,
  type Layout,
} from '@capslock/protocol';

type Rect = Partial<GridRect> & Pick<GridRect, 'x' | 'y'>;
type Placed = [Component | undefined, Rect];

// Grille à partir d'une liste [composant, case] ; un composant absent (option non donnée) est sauté.
function grid(columns: number, rows: number, placed: Placed[]): Grid {
  const positions: Grid['positions'] = {};
  for (const [component, rect] of placed) {
    if (component) positions[component.id] = { w: 1, h: 1, ...rect };
  }
  return { columns, rows, positions };
}

function build(id: string, components: (Component | undefined)[], portrait: Grid, landscape: Grid) {
  return layoutSchema.parse({
    id,
    components: components.filter((component) => component !== undefined),
    portrait,
    landscape,
  }) as Layout;
}

// Boutons sur deux colonnes, à partir de la case (x, y) ; un bouton seul prend les deux colonnes.
function buttonsInPairs(buttons: Component[], x: number, y: number): Placed[] {
  if (buttons.length === 1) return [[buttons[0], { x, y, w: 2 }]];
  return buttons.map((button, index) => [
    button,
    { x: x + (index % 2), y: y + Math.floor(index / 2) },
  ]);
}

export interface ColumnOptions {
  id: string;
  components: Component[];
}

// Un composant par ligne, dans l'ordre donné. La manette garde cette colonne dans les deux orientations.
export function column({ id, components }: ColumnOptions): Layout {
  const placed: Placed[] = components.map((component, y) => [component, { x: 0, y }]);
  const one = grid(1, components.length, placed);
  return build(id, components, one, one);
}

export interface ActionOptions {
  id: string;
  // Croix ou joystick.
  move: Component;
  // 1 à 4 boutons.
  actions: Component[];
  status?: Component;
}

// Jeu d'action ou de plateforme : déplacement à gauche, actions à droite, annonce en haut.
export function action({ id, move, actions, status }: ActionOptions): Layout {
  if (actions.length < 1 || actions.length > 4) {
    throw new Error('Le modèle action prend 1 à 4 boutons.');
  }
  const top = status ? 1 : 0;
  const portrait = grid(4, top + 3, [
    [status, { x: 0, y: 0, w: 4 }],
    [move, { x: 0, y: top, w: 2, h: 3 }],
    ...buttonsInPairs(actions, 2, top + (actions.length > 2 ? 0 : 1)),
  ]);
  const landscape = grid(6, top + 2, [
    [status, { x: 0, y: 0, w: 6 }],
    [move, { x: 0, y: top, w: 2, h: 2 }],
    ...buttonsInPairs(actions, 4, top),
  ]);
  return build(id, [status, move, ...actions], portrait, landscape);
}

export interface VoteOptions {
  id: string;
  choice: Component;
  status?: Component;
  confirm?: Component;
}

// Vote ou quiz : question en haut, choix au centre, validation en bas (à droite en paysage).
export function vote({ id, choice, status, confirm }: VoteOptions): Layout {
  const top = status ? 1 : 0;
  const portrait = grid(1, top + 3 + (confirm ? 1 : 0), [
    [status, { x: 0, y: 0 }],
    [choice, { x: 0, y: top, h: 3 }],
    [confirm, { x: 0, y: top + 3 }],
  ]);
  const landscape = grid(confirm ? 3 : 1, top + 2, [
    [status, { x: 0, y: 0, w: confirm ? 3 : 1 }],
    [choice, { x: 0, y: top, w: confirm ? 2 : 1, h: 2 }],
    [confirm, { x: 2, y: top, h: 2 }],
  ]);
  return build(id, [status, choice, confirm], portrait, landscape);
}

export interface CardsOptions {
  id: string;
  hand: Component;
  status?: Component;
  // 0 à 4 boutons sous la main (piocher, passer…).
  actions?: Component[];
}

// Jeu de cartes : annonce en haut, main en bas, boutons d'action sous la main.
export function cards({ id, hand, status, actions = [] }: CardsOptions): Layout {
  if (actions.length > 4) throw new Error('Le modèle cards prend 4 boutons au plus.');
  const width = Math.max(1, actions.length);
  const top = status ? 1 : 0;
  const bottom = (height: number): Placed[] =>
    actions.map((button, x) => [button, { x, y: top + height }]);
  const portrait = grid(width, top + 3 + (actions.length ? 1 : 0), [
    [status, { x: 0, y: 0, w: width }],
    [hand, { x: 0, y: top, w: width, h: 3 }],
    ...bottom(3),
  ]);
  const landscape = grid(width, top + 2 + (actions.length ? 1 : 0), [
    [status, { x: 0, y: 0, w: width }],
    [hand, { x: 0, y: top, w: width, h: 2 }],
    ...bottom(2),
  ]);
  return build(id, [status, hand, ...actions], portrait, landscape);
}

export interface DrawingOptions {
  id: string;
  drawing: Component;
  status?: Component;
  submit?: Component;
}

// Dessin : consigne en haut, grande zone de dessin, bouton d'envoi en bas (à droite en paysage).
export function drawing({ id, drawing: board, status, submit }: DrawingOptions): Layout {
  const top = status ? 1 : 0;
  const portrait = grid(1, top + 4 + (submit ? 1 : 0), [
    [status, { x: 0, y: 0 }],
    [board, { x: 0, y: top, h: 4 }],
    [submit, { x: 0, y: top + 4 }],
  ]);
  const landscape = grid(submit ? 4 : 1, top + 3, [
    [status, { x: 0, y: 0, w: submit ? 4 : 1 }],
    [board, { x: 0, y: top, w: submit ? 3 : 1, h: 3 }],
    [submit, { x: 3, y: top + 1 }],
  ]);
  return build(id, [status, board, submit], portrait, landscape);
}
