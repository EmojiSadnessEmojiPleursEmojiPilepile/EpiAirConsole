import { layoutSchema, type Layout } from '@capslock/protocol';
import { describe, expect, it } from 'vitest';
import { button, cards, choice, dpad, drawing, status } from './index.ts';
import * as templates from './templates.ts';

const name = { fr: 'Nom', en: 'Name' };
const info = status({ id: 'info', label: name });
const jump = button({ id: 'jump', label: name });
const buttons = ['a', 'b', 'c', 'd'].map((id) => button({ id, label: name }));
const vote = choice({
  id: 'vote',
  label: name,
  choices: [
    { id: 'yes', label: { fr: 'Oui', en: 'Yes' } },
    { id: 'no', label: { fr: 'Non', en: 'No' } },
  ],
});

// Les deux grilles placent chaque composant, sans débordement ni chevauchement (vérifié par le schéma).
function expectValid(layout: Layout, ids: string[]): void {
  expect(layoutSchema.safeParse(layout).success).toBe(true);
  for (const orientation of ['portrait', 'landscape'] as const) {
    expect(Object.keys(layout[orientation]!.positions).sort()).toEqual([...ids].sort());
  }
}

describe('modèles de dispositions', () => {
  it('column met un composant par ligne', () => {
    const layout = templates.column({ id: 'quiz', components: [info, jump] });
    expectValid(layout, ['info', 'jump']);
    expect(layout.portrait!.positions.jump).toEqual({ x: 0, y: 1, w: 1, h: 1 });
  });

  it.each([1, 2, 3, 4])('action place la croix et %i bouton(s)', (count) => {
    const actions = buttons.slice(0, count);
    const move = dpad({ id: 'move', label: name });
    const layout = templates.action({ id: 'platformer', move, actions, status: info });
    expectValid(layout, ['info', 'move', ...actions.map((b) => b.id)]);
    expect(layout.portrait!.positions.move!.x).toBe(0);
    expect(layout.portrait!.positions.a!.x).toBeGreaterThanOrEqual(2);
  });

  it('action refuse 0 ou 5 boutons', () => {
    const move = dpad({ id: 'move', label: name });
    expect(() => templates.action({ id: 'x', move, actions: [] })).toThrow(/1 à 4/);
    expect(() => templates.action({ id: 'x', move, actions: [...buttons, jump] })).toThrow(/1 à 4/);
  });

  it('vote place la question, le choix et la validation', () => {
    expectValid(templates.vote({ id: 'vote', choice: vote, status: info, confirm: jump }), [
      'info',
      'vote',
      'jump',
    ]);
    expectValid(templates.vote({ id: 'vote', choice: vote }), ['vote']);
  });

  it('cards place la main et ses boutons', () => {
    const hand = cards({ id: 'hand', label: name });
    expectValid(templates.cards({ id: 'game', hand, status: info, actions: buttons.slice(0, 2) }), [
      'info',
      'hand',
      'a',
      'b',
    ]);
    expectValid(templates.cards({ id: 'game', hand }), ['hand']);
  });

  it('drawing donne la plus grande place à la zone de dessin', () => {
    const board = drawing({ id: 'sketch', label: name });
    const layout = templates.drawing({ id: 'draw', drawing: board, status: info, submit: jump });
    expectValid(layout, ['info', 'sketch', 'jump']);
    expect(layout.portrait!.positions.sketch!.h).toBe(4);
  });
});
