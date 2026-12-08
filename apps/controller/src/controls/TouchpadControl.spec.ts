import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TouchpadControl from './TouchpadControl.vue';
import { giveBox } from './test-box';

function setup() {
  const wrapper = mount(TouchpadControl, {
    props: {
      component: { id: 'pad', kind: 'touchpad', area: 'center', label: { fr: 'Pavé', en: 'Pad' } },
    },
  });
  const area = wrapper.get('[data-testid="touchpad-area"]');
  giveBox(area);
  const gesture = (name: string) =>
    wrapper.findAll('button').find((button) => button.text() === name)!;
  return { wrapper, area, gesture };
}

describe('zone tactile', () => {
  it('est un groupe nommé avec des boutons pour chaque geste', () => {
    const { wrapper } = setup();
    expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe('Pavé');
    expect(wrapper.findAll('button').map((button) => button.text())).toEqual([
      'Glisser vers le haut',
      'Glisser vers le bas',
      'Glisser vers la gauche',
      'Glisser vers la droite',
      'Toucher au centre',
    ]);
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

  it('donne la direction du plus grand déplacement', async () => {
    const { wrapper, area } = setup();
    for (const [x, y] of [
      [50, 90],
      [50, 10],
      [90, 50],
      [10, 50],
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

  it('se joue avec les boutons des gestes', async () => {
    const { wrapper, gesture } = setup();
    await gesture('Glisser vers le haut').trigger('click');
    await gesture('Toucher au centre').trigger('click');
    expect(wrapper.emitted('input')).toEqual([['swipe', 'up'], ['start', [0.5, 0.5]], ['end']]);
  });
});
