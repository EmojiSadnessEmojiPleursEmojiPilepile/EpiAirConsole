import { componentSchema, layoutSchema, matchesPrivateValue } from '@capslock/protocol';
import { describe, expect, it } from 'vitest';
import {
  avatar,
  button,
  cards,
  choice,
  dpad,
  drawing,
  joystick,
  label,
  layout,
  status,
  text,
  tilt,
  touchpad,
  validateLayout,
  type HapticsPattern,
  type PrivateMessage,
} from './index.ts';

const name = { fr: 'Nom', en: 'Name' };

const built = {
  button: button({ id: 'jump', label: name }),
  dpad: dpad({ id: 'move', label: name, axes: 'horizontal' }),
  joystick: joystick({ id: 'aim', label: name }),
  touchpad: touchpad({ id: 'pad', label: name }),
  text: text({ id: 'answer', label: name, maxLength: 20 }),
  choice: choice({
    id: 'vote',
    label: name,
    choices: [
      { id: 'yes', label: { fr: 'Oui', en: 'Yes' } },
      { id: 'no', label: { fr: 'Non', en: 'No' } },
    ],
  }),
  drawing: drawing({ id: 'sketch', label: name }),
  tilt: tilt({ id: 'steer', label: name }),
  label: label({ id: 'title', label: name, text: { fr: 'Salut', en: 'Hi' } }),
  status: status({ id: 'info', label: name }),
  cards: cards({ id: 'hand', label: name }),
  avatar: avatar({ id: 'me', label: name }),
};

describe("fonctions d'aide des composants", () => {
  it.each(Object.entries(built))(
    '%s rend un composant valide pour le schéma',
    (kind, component) => {
      expect(component.kind).toBe(kind);
      expect(componentSchema.safeParse(component).success).toBe(true);
    },
  );

  it('applique les valeurs par défaut', () => {
    expect(dpad({ id: 'move', label: name }).axes).toBe('both');
    expect(text({ id: 'answer', label: name }).maxLength).toBe(100);
    expect(tilt({ id: 'steer', label: name }).axes).toBe('both');
    expect(cards({ id: 'hand', label: name }).spread).toBe('hand');
  });

  it('refuse un composant invalide avec un message lisible', () => {
    expect(() => button({ id: 'Jump!', label: name })).toThrow(/Composant Jump! invalide/);
    expect(() =>
      choice({
        id: 'vote',
        label: name,
        choices: [{ id: 'yes', label: name }],
      }),
    ).toThrow(/choices/);
  });
});

describe('dispositions', () => {
  const options = {
    id: 'main',
    components: [built.dpad, built.button],
    landscape: { columns: 2, rows: 1, positions: { move: { x: 0, y: 0 }, jump: { x: 1, y: 0 } } },
  };

  it('layout rend une disposition valide', () => {
    expect(layoutSchema.safeParse(layout(options)).success).toBe(true);
  });

  it('validateLayout accepte une disposition complète', () => {
    const components = Object.values(built).slice(0, 10);
    const positions = Object.fromEntries(components.map((c, y) => [c.id, { x: 0, y }]));
    const result = validateLayout({
      id: 'main',
      components,
      portrait: { columns: 1, rows: 10, positions },
    });
    expect(result).toEqual({ ok: true, layout: expect.objectContaining({ id: 'main' }) });
  });

  it('validateLayout refuse un composant qui sort de la grille', () => {
    const result = validateLayout({
      ...options,
      landscape: {
        ...options.landscape,
        positions: { move: { x: 0, y: 0 }, jump: { x: 2, y: 0 } },
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('jump sort de la grille');
  });

  it("validateLayout refuse une valeur qui n'est pas une disposition", () => {
    expect(validateLayout(Object.values(built)).ok).toBe(false);
    expect(validateLayout(null).ok).toBe(false);
  });

  it('validateLayout rend une erreur lisible pour une disposition invalide', () => {
    const result = validateLayout({ ...options, components: [built.button, built.button] });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/^Disposition invalide :/);
      expect(result.error).toContain('Deux composants ont le même id.');
      expect(result.error).toContain('components');
    }
  });

  it('layout lève une erreur pour une disposition invalide', () => {
    expect(() => layout({ ...options, components: [] })).toThrow(/Disposition main invalide/);
  });
});

describe('types des valeurs privées et des vibrations', () => {
  it('les types correspondent aux schémas du protocole', () => {
    const messages: PrivateMessage[] = [
      { component: 'title', value: 'Ton tour' },
      { component: 'hand', value: [{ id: 'ace', text: 'As de cœur' }] },
    ];
    const pattern: HapticsPattern = [100, 50, 100];
    const all = layout({
      id: 'all',
      components: [built.label, built.cards],
      portrait: { columns: 1, rows: 2, positions: { title: { x: 0, y: 0 }, hand: { x: 0, y: 1 } } },
    });

    for (const { component, value } of messages) {
      expect(matchesPrivateValue(component, value, all)).toEqual({ ok: true });
    }
    expect(pattern).toHaveLength(3);
  });
});
