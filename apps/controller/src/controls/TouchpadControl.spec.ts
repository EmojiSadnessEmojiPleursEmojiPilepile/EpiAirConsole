import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { computed } from 'vue';
import { GESTURE_BUTTONS } from '../layout/gesture-buttons';
import TouchpadControl from './TouchpadControl.vue';
import { giveBox } from './test-box';

const component = { id: 'pad', kind: 'touchpad', label: { fr: 'Pavé', en: 'Pad' } } as const;

function setup() {
  const wrapper = mount(TouchpadControl, { props: { component } });
  const area = wrapper.get('[data-testid="touchpad-area"]');
  giveBox(area);
  return { wrapper, area };
}

// Option d'accessibilité « Boutons à la place des gestes » activée.
function setupButtons() {
  const wrapper = mount(TouchpadControl, {
    props: { component },
    global: { provide: { [GESTURE_BUTTONS as symbol]: computed(() => true) } },
  });
  const button = (name: string) =>
    wrapper
      .findAll('button')
      .find((item) => (item.attributes('aria-label') ?? item.text()) === name)!;
  return { wrapper, button };
}

describe('zone tactile', () => {
  it('est un groupe nommé, sans bouton de geste par défaut', () => {
    const { wrapper } = setup();
    expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe('Pavé');
    expect(wrapper.findAll('button')).toHaveLength(0);
  });

  it('envoie start, move et end avec des points de 0 à 1, puis le balayage', async () => {
    const { wrapper, area } = setup();
    await area.trigger('pointerdown', { clientX: 10, clientY: 10 });
    await area.trigger('pointerdown', { clientX: 50, clientY: 50 });
    await area.trigger('pointermove', { clientX: 50, clientY: 10 });
    await area.trigger('pointerup', { clientX: 140, clientY: 10 });
    expect(wrapper.emitted('input')).toEqual([
      ['start', [0.1, 0.1]],
      ['move', [0.5, 0.1]],
      ['move', [1, 0.1]],
      ['end'],
      ['swipe', 'right'],
    ]);
  });

  it('donne la plus proche des 8 directions', async () => {
    const { wrapper, area } = setup();
    for (const [x, y] of [
      [50, 90],
      [50, 10],
      [90, 50],
      [10, 50],
      [20, 20],
      [80, 20],
      [20, 80],
      [85, 80],
    ] as const) {
      await area.trigger('pointerdown', { clientX: 50, clientY: 50 });
      await area.trigger('pointerup', { clientX: x, clientY: y });
    }
    const swipes = wrapper.emitted('input')!.filter(([kind]) => kind === 'swipe');
    expect(swipes).toEqual([
      ['swipe', 'down'],
      ['swipe', 'up'],
      ['swipe', 'right'],
      ['swipe', 'left'],
      ['swipe', 'up-left'],
      ['swipe', 'up-right'],
      ['swipe', 'down-left'],
      ['swipe', 'down-right'],
    ]);
  });

  it("n'envoie pas de balayage pour un geste court ou annulé", async () => {
    const { wrapper, area } = setup();
    await area.trigger('pointerdown', { clientX: 50, clientY: 50 });
    await area.trigger('pointerup', { clientX: 55, clientY: 50 });
    await area.trigger('pointerdown', { clientX: 10, clientY: 50 });
    await area.trigger('pointermove', { clientX: 90, clientY: 50 });
    await area.trigger('pointercancel');
    await area.trigger('pointermove', { clientX: 20, clientY: 50 });
    await area.trigger('pointerup');
    expect(wrapper.emitted('input')!.map(([kind]) => kind)).toEqual([
      'start',
      'move',
      'end',
      'start',
      'move',
      'end',
    ]);
  });

  it('devient une grille de 8 flèches avec le toucher au centre', () => {
    const { wrapper } = setupButtons();
    expect(wrapper.find('[data-testid="touchpad-area"]').exists()).toBe(false);
    expect(
      wrapper.findAll('button').map((item) => item.attributes('aria-label') ?? item.text()),
    ).toEqual([
      'Glisser vers le haut à gauche',
      'Glisser vers le haut',
      'Glisser vers le haut à droite',
      'Glisser vers la gauche',
      'Toucher au centre',
      'Glisser vers la droite',
      'Glisser vers le bas à gauche',
      'Glisser vers le bas',
      'Glisser vers le bas à droite',
    ]);
  });

  it('se joue avec les boutons fléchés', async () => {
    const { wrapper, button } = setupButtons();
    await button('Glisser vers le haut à droite').trigger('click');
    await button('Toucher au centre').trigger('click');
    expect(wrapper.emitted('input')).toEqual([
      ['swipe', 'up-right'],
      ['start', [0.5, 0.5]],
      ['end'],
    ]);
  });
});
