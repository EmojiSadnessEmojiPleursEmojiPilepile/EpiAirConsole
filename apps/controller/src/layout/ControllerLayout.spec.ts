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

  it("partage la hauteur de l'écran entre les lignes, sans la dépasser", () => {
    const style = setup().get('main').attributes('style');
    expect(style).toContain('minmax(var(--touch-target-min, 44px), 1fr)');
    expect(style).not.toContain('min-content');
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

describe('couleur d’accent et états des composants', () => {
  const avatar = { type: 'preset', id: 'square' } as const;
  const players = [
    {
      playerId: 'p1',
      nickname: 'Zoé',
      avatar,
      color: 5,
      shape: 0,
      status: 'connected',
      simulated: false,
    },
    {
      playerId: 'p2',
      nickname: 'Max',
      avatar,
      color: 2,
      shape: 3,
      status: 'connected',
      simulated: false,
    },
  ] as const;
  const withStates: Layout = {
    ...layout,
    components: [
      {
        id: 'move',
        kind: 'dpad',
        axes: 'horizontal',
        label: label('Déplacement'),
        state: 'highlighted',
      },
      { id: 'jump', kind: 'button', label: label('Sauter'), state: 'disabled', accent: 1 },
      { id: 'info', kind: 'avatar', label: label('Adversaire'), player: 'p2' },
      { id: 'aim', kind: 'joystick', label: label('Viser') },
      { id: 'later', kind: 'label', label: label('Plus tard') },
    ],
  };

  function mountStates() {
    return mount(ControllerLayout, {
      props: { layout: withStates, privateValues: {}, players: [...players], playerId: 'p1' },
    });
  }
  const cellOf = (wrapper: ReturnType<typeof mountStates>, id: string) =>
    wrapper.get(`[data-component="${id}"]`).element.closest('.cell') as HTMLElement;

  it('prend la couleur du joueur, ou l’accent donné par le jeu', () => {
    const wrapper = mountStates();
    expect(cellOf(wrapper, 'aim').style.getPropertyValue('--accent')).toBe('var(--player-violet)');
    expect(cellOf(wrapper, 'jump').style.getPropertyValue('--accent')).toBe('var(--player-amber)');
  });

  it('grise un composant : il est annoncé et n’envoie plus rien', async () => {
    const wrapper = mountStates();
    const cell = cellOf(wrapper, 'jump');
    expect(cell.classList).toContain('state-disabled');
    expect(cell.textContent).toContain('Indisponible pour le moment.');
    const jump = wrapper.get('[data-component="jump"]');
    expect(jump.attributes('aria-disabled')).toBe('true');
    await jump.trigger('pointerdown');
    expect(wrapper.emitted('input')).toBeUndefined();
  });

  it('met un composant en avant', () => {
    const cell = cellOf(mountStates(), 'move');
    expect(cell.classList).toContain('state-highlighted');
    expect(cell.textContent).toContain('Mis en avant.');
  });

  it('donne les joueurs du salon au composant avatar', () => {
    expect(mountStates().get('[data-component="info"]').text()).toContain('Max');
  });
});

describe('option « Boutons à la place des gestes »', () => {
  const padLayout: Layout = {
    id: 'pad',
    components: [{ id: 'pad', kind: 'touchpad', label: label('Tir') }],
    portrait: { columns: 1, rows: 1, positions: { pad: { x: 0, y: 0, w: 1, h: 1 } } },
  };

  it.each([
    [false, 'touchpad-area'],
    [true, 'touchpad-buttons'],
  ])('avec l’option à %s, la zone tactile affiche %s', (gestureButtons, testId) => {
    const wrapper = mount(ControllerLayout, {
      props: { layout: padLayout, privateValues: {}, gestureButtons },
    });
    expect(wrapper.find(`[data-testid="${testId}"]`).exists()).toBe(true);
  });
});
