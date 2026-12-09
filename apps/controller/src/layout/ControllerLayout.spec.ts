import type { Component, Layout } from '@capslock/protocol';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ControllerLayout from './ControllerLayout.vue';

const label = (fr: string) => ({ fr, en: fr });

const layout: Layout = {
  id: 'main',
  components: [
    { id: 'move', kind: 'dpad', axes: 'horizontal', label: label('Déplacement') },
    { id: 'jump', kind: 'button', label: label('Sauter') },
    { id: 'info', kind: 'status', label: label('Annonce') },
    { id: 'aim', kind: 'joystick', label: label('Viser') },
    // Composant d'une version plus récente du protocole.
    {
      id: 'later',
      kind: 'hologram',
      label: label('Plus tard'),
    } as unknown as Component,
  ],
  portrait: {
    columns: 2,
    rows: 4,
    positions: {
      info: { x: 0, y: 0, w: 2, h: 1 },
      aim: { x: 0, y: 1, w: 2, h: 1 },
      move: { x: 0, y: 2, w: 1, h: 1 },
      jump: { x: 1, y: 2, w: 1, h: 1 },
      later: { x: 0, y: 3, w: 2, h: 1 },
    },
  },
  landscape: {
    columns: 3,
    rows: 2,
    positions: {
      info: { x: 0, y: 0, w: 2, h: 1 },
      later: { x: 2, y: 0, w: 1, h: 1 },
      move: { x: 0, y: 1, w: 1, h: 1 },
      aim: { x: 1, y: 1, w: 1, h: 1 },
      jump: { x: 2, y: 1, w: 1, h: 1 },
    },
  },
};

function setup(
  privateValues: Record<string, unknown> = {},
  screen: 'portrait' | 'landscape' = 'portrait',
) {
  return mount(ControllerLayout, { props: { layout, privateValues, screen } });
}

const areaOf = (wrapper: ReturnType<typeof setup>, id: string) =>
  (wrapper.get(`[data-component="${id}"]`).element.closest('.cell') as HTMLElement).style.gridArea;

describe('disposition de la manette', () => {
  it('place chaque composant dans la case donnée par le jeu', () => {
    const wrapper = setup();
    expect(wrapper.get('main').attributes('style')).toContain('repeat(2,');
    expect(areaOf(wrapper, 'info')).toBe('1 / 1 / span 1 / span 2');
    expect(areaOf(wrapper, 'jump')).toBe('3 / 2 / span 1 / span 1');
  });

  it("prend la grille de l'orientation du téléphone", () => {
    const wrapper = setup({}, 'landscape');
    expect(wrapper.get('main').classes()).toContain('orientation-landscape');
    expect(areaOf(wrapper, 'jump')).toBe('2 / 3 / span 1 / span 1');
  });

  it('suit l’ordre de lecture de la grille pour le focus', () => {
    const order = setup({}, 'landscape')
      .findAll('[data-component]')
      .map((element) => element.attributes('data-component'));
    expect(order).toEqual(['info', 'later', 'move', 'aim', 'jump']);
  });

  it('remonte chaque action avec l’identifiant du composant', async () => {
    const wrapper = setup();
    const jump = wrapper.get('[data-component="jump"]');
    await jump.trigger('pointerdown');
    await jump.trigger('pointerup');
    expect(wrapper.emitted('input')).toEqual([
      ['jump', 'down', undefined],
      ['jump', 'up', undefined],
    ]);
  });

  it('donne au composant d’affichage la valeur de son message privé', () => {
    const wrapper = setup({ info: 'À toi !' });
    expect(wrapper.get('[role="status"]').text()).toBe('À toi !');
  });

  it('signale un composant pas encore disponible', () => {
    expect(setup().get('[data-component="later"]').text()).toContain('hologram');
  });
});
