import { describe, expect, it } from 'vitest';
import { componentSchema, layoutSchema, type Layout } from './common.ts';
import { CARDS_MAX, STROKE_MAX_POINTS, matchesLayout, matchesPrivateValue } from './controllers.ts';

const label = { fr: 'Nom', en: 'Name' };

const components = {
  button: { id: 'jump', kind: 'button', area: 'right', label },
  dpad: { id: 'move', kind: 'dpad', area: 'left', label, axes: 'horizontal' },
  joystick: { id: 'aim', kind: 'joystick', area: 'right-bottom', label },
  touchpad: { id: 'pad', kind: 'touchpad', area: 'center', label },
  text: { id: 'answer', kind: 'text', area: 'top', label, maxLength: 5 },
  choice: {
    id: 'vote',
    kind: 'choice',
    area: 'center',
    label,
    choices: [
      { id: 'yes', label: { fr: 'Oui', en: 'Yes' } },
      { id: 'no', label: { fr: 'Non', en: 'No' } },
    ],
  },
  drawing: { id: 'sketch', kind: 'drawing', area: 'center', label },
  tilt: { id: 'steer', kind: 'tilt', area: 'center', label },
  label: { id: 'title', kind: 'label', area: 'top', label, text: { fr: 'Salut', en: 'Hi' } },
  status: { id: 'info', kind: 'status', area: 'bottom', label },
  cards: { id: 'hand', kind: 'cards', area: 'bottom', label },
};

const layout: Layout = layoutSchema.parse({
  id: 'all',
  orientation: 'landscape',
  components: Object.values(components),
});

describe('schémas des composants', () => {
  it.each(Object.entries(components))('accepte un composant %s valide', (_, component) => {
    expect(componentSchema.safeParse(component).success).toBe(true);
  });

  it.each([
    ['sans nom anglais', { ...components.button, label: { fr: 'Sauter' } }],
    ['avec une option inconnue', { ...components.button, color: 'red' }],
    ['avec une zone inconnue', { ...components.button, area: 'corner' }],
    ['dpad aux axes inconnus', { ...components.dpad, axes: 'diagonal' }],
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
    expect(layoutSchema.safeParse({ ...layout, components: many }).success).toBe(false);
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
    ['touchpad fin', { c: 'pad', k: 'end' }],
    ['text', { c: 'answer', k: 'submit', d: 'oui' }],
    ['choice', { c: 'vote', k: 'submit', d: 'no' }],
    ['drawing', { c: 'sketch', k: 'stroke', d: [[0.1, 0.2]] }],
    ['drawing validé', { c: 'sketch', k: 'submit', d: 'Un chat' }],
    ['drawing effacé', { c: 'sketch', k: 'clear' }],
    ['tilt', { c: 'steer', k: 'move', d: [0, -1] }],
  ])('accepte une entrée %s valide', (_, input) => {
    expect(matchesLayout(input, layout)).toEqual({ ok: true });
  });

  it.each([
    ['joystick hors bornes', { c: 'aim', k: 'move', d: [1.5, 0] }],
    ['touchpad hors bornes', { c: 'pad', k: 'move', d: [-0.1, 0.5] }],
    ['tilt hors bornes', { c: 'steer', k: 'move', d: [0, 2] }],
    ['dpad hors axe', { c: 'move', k: 'down', d: 'up' }],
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

  it('refuse un composant absent de la manette', () => {
    expect(matchesLayout({ c: 'fire', k: 'down' }, layout)).toMatchObject({
      ok: false,
      message: expect.stringContaining('fire'),
    });
  });

  it('refuse une entrée sur un composant d’affichage', () => {
    expect(matchesLayout({ c: 'hand', k: 'down' }, layout).ok).toBe(false);
  });
});

describe('matchesPrivateValue', () => {
  it('accepte une valeur valide pour chaque composant d’affichage', () => {
    expect(matchesPrivateValue('title', 'Manche 2', layout)).toEqual({ ok: true });
    expect(matchesPrivateValue('info', 'À toi de jouer', layout)).toEqual({ ok: true });
    expect(matchesPrivateValue('hand', [{ id: 'c-1', text: 'As' }], layout)).toEqual({ ok: true });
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
    ['composant d’entrée', 'jump', 'texte'],
    ['composant absent', 'score', 'texte'],
  ])('refuse une valeur %s', (_, componentId, value) => {
    expect(matchesPrivateValue(componentId, value, layout).ok).toBe(false);
  });
});
