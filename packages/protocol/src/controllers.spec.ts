import { describe, expect, it } from 'vitest';
import {
  componentSchema,
  forcedOrientation,
  layoutOrientations,
  layoutSchema,
  type Layout,
} from './common.ts';
import {
  CARDS_MAX,
  STROKE_MAX_POINTS,
  matchesLayout,
  matchesPrivateValue,
  withComponentState,
} from './controllers.ts';

const label = { fr: 'Nom', en: 'Name' };

const components = {
  button: { id: 'jump', kind: 'button', label },
  dpad: { id: 'move', kind: 'dpad', label, axes: 'horizontal' },
  joystick: { id: 'aim', kind: 'joystick', label },
  touchpad: { id: 'pad', kind: 'touchpad', label },
  text: { id: 'answer', kind: 'text', label, maxLength: 5 },
  choice: {
    id: 'vote',
    kind: 'choice',
    label,
    choices: [
      { id: 'yes', label: { fr: 'Oui', en: 'Yes' } },
      { id: 'no', label: { fr: 'Non', en: 'No' } },
    ],
  },
  drawing: { id: 'sketch', kind: 'drawing', label },
  tilt: { id: 'steer', kind: 'tilt', label },
  label: { id: 'title', kind: 'label', label, text: { fr: 'Salut', en: 'Hi' } },
  status: { id: 'info', kind: 'status', label },
  cards: { id: 'hand', kind: 'cards', label },
  avatar: { id: 'me', kind: 'avatar', label, player: 'p2' },
};

const tilts = { side: 'horizontal', pitch: 'vertical' } as const;

// Une colonne : un composant par ligne.
const column = (ids: string[]) => ({
  columns: 1,
  rows: ids.length,
  positions: Object.fromEntries(ids.map((id, y) => [id, { x: 0, y }])),
});

const layout: Layout = layoutSchema.parse({
  id: 'all',
  components: Object.values(components),
  landscape: column(Object.values(components).map((component) => component.id)),
});

const tiltLayout: Layout = layoutSchema.parse({
  id: 'tilts',
  components: Object.entries(tilts).map(([id, axes]) => ({ id, kind: 'tilt', label, axes })),
  portrait: column(Object.keys(tilts)),
});

describe('schémas des composants', () => {
  it.each(Object.entries(components))('accepte un composant %s valide', (_, component) => {
    expect(componentSchema.safeParse(component).success).toBe(true);
  });

  it.each([
    ['sans nom anglais', { ...components.button, label: { fr: 'Sauter' } }],
    ['avec une option inconnue', { ...components.button, color: 'red' }],
    ["avec l'ancienne zone area", { ...components.button, area: 'left' }],
    ['dpad aux axes inconnus', { ...components.dpad, axes: 'diagonal' }],
    ['tilt aux axes inconnus', { ...components.tilt, axes: 'diagonal' }],
    ['avec un accent hors des 8 couleurs', { ...components.button, accent: 8 }],
    ['avec un état inconnu', { ...components.button, state: 'hidden' }],
    ['cards à la disposition inconnue', { ...components.cards, spread: 'fan' }],
    ['text au-delà du plafond de 120', { ...components.text, maxLength: 121 }],
    ['choice à un seul choix', { ...components.choice, choices: [components.choice.choices[0]] }],
    [
      'choice aux ids en double',
      {
        ...components.choice,
        choices: [components.choice.choices[0], components.choice.choices[0]],
      },
    ],
    ['kind inconnu', { ...components.button, kind: 'lever' }],
  ])('refuse un composant %s', (_, component) => {
    expect(componentSchema.safeParse(component).success).toBe(false);
  });

  it('applique les valeurs par défaut', () => {
    const dpad = componentSchema.parse({ ...components.dpad, axes: undefined });
    const text = componentSchema.parse({ ...components.text, maxLength: undefined });
    expect(dpad).toHaveProperty('axes', 'both');
    expect(text).toHaveProperty('maxLength', 100);
  });
});

describe('schéma d’une disposition', () => {
  it('refuse deux composants avec le même id', () => {
    const result = layoutSchema.safeParse({
      ...layout,
      components: [components.button, components.button],
    });
    expect(result.success).toBe(false);
  });

  it('refuse une disposition vide ou trop grande', () => {
    expect(layoutSchema.safeParse({ ...layout, components: [] }).success).toBe(false);
    const many = Array.from({ length: 13 }, (_, i) => ({ ...components.button, id: `b-${i}` }));
    const manyIds = many.map((component) => component.id);
    expect(
      layoutSchema.safeParse({ ...layout, components: many, landscape: column(manyIds) }).success,
    ).toBe(false);
  });
});

describe('grilles de la disposition', () => {
  const two = [components.button, components.dpad];
  const grid = (positions: Record<string, object>, columns = 2, rows = 1) => ({
    columns,
    rows,
    positions,
  });
  const parse = (portrait: object | undefined, landscape?: object) =>
    layoutSchema.safeParse({ id: 'main', components: two, portrait, landscape });
  const messages = (result: ReturnType<typeof parse>) =>
    result.success ? [] : result.error.issues.map((issue) => issue.message);

  it('accepte une grille par orientation, ou les deux', () => {
    const ok = grid({ jump: { x: 0, y: 0 }, move: { x: 1, y: 0 } });
    expect(parse(ok).success).toBe(true);
    expect(parse(undefined, ok).success).toBe(true);
    expect(parse(ok, ok).success).toBe(true);
  });

  it('refuse une disposition sans grille', () => {
    expect(messages(parse(undefined))).toEqual([
      'Donne au moins une grille : portrait ou landscape.',
    ]);
  });

  it.each([
    [
      'qui sort de la grille',
      { jump: { x: 0, y: 0 }, move: { x: 1, y: 0, w: 2 } },
      'move sort de la grille (2 × 1).',
    ],
    [
      'qui chevauche un autre',
      { jump: { x: 0, y: 0, w: 2 }, move: { x: 1, y: 0 } },
      'move chevauche jump.',
    ],
    ['sans place', { jump: { x: 0, y: 0 } }, "move n'a pas de place dans la grille."],
    [
      'inconnu',
      { jump: { x: 0, y: 0 }, move: { x: 1, y: 0 }, ghost: { x: 0, y: 0 } },
      'Composant inconnu dans la grille : ghost.',
    ],
  ])('refuse un composant %s', (_, positions, message) => {
    expect(messages(parse(grid(positions)))).toContain(message);
  });

  it('dit quelle orientation le jeu impose', () => {
    const ok = grid({ jump: { x: 0, y: 0 }, move: { x: 1, y: 0 } });
    const only = layoutSchema.parse({ id: 'main', components: two, landscape: ok });
    const both = layoutSchema.parse({ id: 'main', components: two, portrait: ok, landscape: ok });
    expect(forcedOrientation(only)).toBe('landscape');
    expect(forcedOrientation(both)).toBeNull();
    expect(layoutOrientations(both)).toEqual(['portrait', 'landscape']);
  });
});

describe('matchesLayout', () => {
  it.each([
    ['button', { c: 'jump', k: 'down' }],
    ['dpad', { c: 'move', k: 'up', d: 'left' }],
    ['joystick', { c: 'aim', k: 'move', d: [-1, 0.5] }],
    ['joystick au repos', { c: 'aim', k: 'release' }],
    ['touchpad', { c: 'pad', k: 'start', d: [0, 1] }],
    ['touchpad swipe', { c: 'pad', k: 'swipe', d: 'up' }],
    ['touchpad swipe en diagonale', { c: 'pad', k: 'swipe', d: 'down-left' }],
    ['touchpad fin', { c: 'pad', k: 'end' }],
    ['text', { c: 'answer', k: 'submit', d: 'oui' }],
    ['choice', { c: 'vote', k: 'submit', d: 'no' }],
    ['drawing', { c: 'sketch', k: 'stroke', d: [[0.1, 0.2]] }],
    ['drawing validé', { c: 'sketch', k: 'submit', d: 'Un chat' }],
    ['drawing effacé', { c: 'sketch', k: 'clear' }],
    ['tilt', { c: 'steer', k: 'move', d: [0, -1] }],
    ['carte choisie', { c: 'hand', k: 'select', d: 'c-1' }],
    ['carte jouée', { c: 'hand', k: 'play', d: 'c-1' }],
  ])('accepte une entrée %s valide', (_, input) => {
    expect(matchesLayout(input, layout)).toEqual({ ok: true });
  });

  it.each([
    ['joystick hors bornes', { c: 'aim', k: 'move', d: [1.5, 0] }],
    ['touchpad hors bornes', { c: 'pad', k: 'move', d: [-0.1, 0.5] }],
    ['touchpad swipe inconnu', { c: 'pad', k: 'swipe', d: 'left-up' }],
    ['tilt hors bornes', { c: 'steer', k: 'move', d: [0, 2] }],
    ['dpad hors axe', { c: 'move', k: 'down', d: 'up' }],
    ['carte sans id', { c: 'hand', k: 'play' }],
    ['carte avec un événement inconnu', { c: 'hand', k: 'down', d: 'c-1' }],
    ['button avec données', { c: 'jump', k: 'down', d: 1 }],
    ['button avec un événement inconnu', { c: 'jump', k: 'move' }],
    ['text trop long', { c: 'answer', k: 'submit', d: 'bonjour' }],
    ['text vide', { c: 'answer', k: 'submit', d: '' }],
    ['choice inconnu', { c: 'vote', k: 'submit', d: 'maybe' }],
    [
      'trait trop long',
      { c: 'sketch', k: 'stroke', d: Array.from({ length: STROKE_MAX_POINTS + 1 }, () => [0, 0]) },
    ],
  ])('refuse une entrée %s', (_, input) => {
    const result = matchesLayout(input, layout);
    expect(result.ok).toBe(false);
  });

  it('garde à 0 l’axe de tilt que le jeu n’a pas demandé', () => {
    expect(matchesLayout({ c: 'side', k: 'move', d: [0, 0.4] }, tiltLayout)).toEqual({ ok: true });
    expect(matchesLayout({ c: 'pitch', k: 'move', d: [-0.4, 0] }, tiltLayout)).toEqual({
      ok: true,
    });
    expect(matchesLayout({ c: 'side', k: 'move', d: [0.2, 0.4] }, tiltLayout).ok).toBe(false);
    expect(matchesLayout({ c: 'pitch', k: 'move', d: [0, 0.4] }, tiltLayout).ok).toBe(false);
  });

  it('refuse un composant absent de la manette', () => {
    expect(matchesLayout({ c: 'fire', k: 'down' }, layout)).toMatchObject({
      ok: false,
      message: expect.stringContaining('fire'),
    });
  });

  it('refuse une entrée sur un composant d’affichage', () => {
    expect(matchesLayout({ c: 'title', k: 'down' }, layout).ok).toBe(false);
    expect(matchesLayout({ c: 'me', k: 'down' }, layout).ok).toBe(false);
  });

  it('refuse une entrée sur un composant grisé, et l’accepte à nouveau ensuite', () => {
    const disabled = withComponentState(layout, 'jump', 'disabled')!;
    expect(matchesLayout({ c: 'jump', k: 'down' }, disabled)).toEqual({
      ok: false,
      message: 'jump est grisé.',
    });
    const back = withComponentState(disabled, 'jump', 'normal')!;
    expect(matchesLayout({ c: 'jump', k: 'down' }, back)).toEqual({ ok: true });
    const highlighted = withComponentState(layout, 'jump', 'highlighted')!;
    expect(matchesLayout({ c: 'jump', k: 'down' }, highlighted)).toEqual({ ok: true });
  });

  it('withComponentState rend null pour un composant absent', () => {
    expect(withComponentState(layout, 'ghost', 'disabled')).toBeNull();
  });
});

describe('matchesPrivateValue', () => {
  it('accepte une valeur valide pour chaque composant d’affichage', () => {
    expect(matchesPrivateValue('title', 'Manche 2', layout)).toEqual({ ok: true });
    expect(matchesPrivateValue('info', 'À toi de jouer', layout)).toEqual({ ok: true });
    expect(matchesPrivateValue('hand', [{ id: 'c-1', text: 'As' }], layout)).toEqual({ ok: true });
    const hand = [
      { id: 'c-1', text: 'As de cœur', image: 'cards/heart-ace' },
      { id: 'c-2', faceDown: true },
    ];
    expect(matchesPrivateValue('hand', hand, layout)).toEqual({ ok: true });
  });

  it.each([
    ['label trop long', 'title', 'x'.repeat(201)],
    ['status non textuel', 'info', 42],
    [
      'trop de cartes',
      'hand',
      Array.from({ length: CARDS_MAX + 1 }, (_, i) => ({ id: `c-${i}`, text: 'As' })),
    ],
    [
      'cartes aux ids en double',
      'hand',
      [
        { id: 'c', text: 'As' },
        { id: 'c', text: 'Roi' },
      ],
    ],
    ['carte de face sans texte', 'hand', [{ id: 'c', image: 'cards/heart-ace' }]],
    ['carte à l’image mal nommée', 'hand', [{ id: 'c', text: 'As', image: '../secret' }]],
    ['composant d’entrée', 'jump', 'texte'],
    ['avatar', 'me', 'texte'],
    ['composant absent', 'score', 'texte'],
  ])('refuse une valeur %s', (_, componentId, value) => {
    expect(matchesPrivateValue(componentId, value, layout).ok).toBe(false);
  });
});
