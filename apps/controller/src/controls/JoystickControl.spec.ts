import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { computed } from 'vue';
import { GESTURE_BUTTONS } from '../layout/gesture-buttons';
import JoystickControl from './JoystickControl.vue';
import { giveBox } from './test-box';

function setup(gestureButtons = false) {
  const wrapper = mount(JoystickControl, {
    props: {
      component: { id: 'aim', kind: 'joystick', label: { fr: 'Viser', en: 'Aim' } },
    },
    global: { provide: { [GESTURE_BUTTONS as symbol]: computed(() => gestureButtons) } },
  });
  const base = wrapper.get('[data-testid="joystick-base"]');
  giveBox(base);
  const edge = (name: string) =>
    wrapper.findAll('button').find((button) => button.attributes('aria-label') === name)!;
  return { wrapper, base, edge };
}

describe('joystick', () => {
  it.each([
    [false, true],
    [true, false],
  ])('avec l’option des boutons à %s, cache les flèches au toucher : %s', (option, hidden) => {
    const { wrapper } = setup(option);
    expect(wrapper.get('[role="group"]').classes('edges-hidden')).toBe(hidden);
    expect(wrapper.findAll('button')).toHaveLength(4);
  });

  it('est un groupe nommé avec quatre boutons sur le bord', () => {
    const { wrapper } = setup();
    expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe('Viser');
    expect(wrapper.findAll('button').map((button) => button.attributes('aria-label'))).toEqual([
      'Haut',
      'Gauche',
      'Droite',
      'Bas',
    ]);
  });

  it('reste au centre là où le doigt se pose, même sur le bord', async () => {
    const { wrapper, base } = setup();
    await base.trigger('pointerdown', { clientX: 100, clientY: 50 });
    expect(wrapper.emitted('input')).toBeUndefined();
    expect(wrapper.get('.knob').attributes('style')).toContain('--x: 0');
  });

  it('suit le déplacement depuis le point de contact, puis release au lâcher', async () => {
    const { wrapper, base } = setup();
    await base.trigger('pointerdown', { clientX: 100, clientY: 50 });
    await base.trigger('pointermove', { clientX: 50, clientY: 50 });
    await base.trigger('pointermove', { clientX: 100, clientY: 0 });
    await base.trigger('pointerup');
    expect(wrapper.emitted('input')).toEqual([['move', [-1, 0]], ['move', [0, -1]], ['release']]);
  });

  it('garde le joystick dans le cercle', async () => {
    const { wrapper, base } = setup();
    await base.trigger('pointerdown', { clientX: 50, clientY: 50 });
    await base.trigger('pointermove', { clientX: 150, clientY: 150 });
    expect(wrapper.emitted('input')).toEqual([['move', [0.71, 0.71]]]);
  });

  it("n'envoie pas un mouvement sous le seuil", async () => {
    const { wrapper, base } = setup();
    await base.trigger('pointerdown', { clientX: 52, clientY: 50 });
    await base.trigger('pointermove', { clientX: 200, clientY: 50 });
    await base.trigger('pointercancel');
    await base.trigger('lostpointercapture');
    expect(wrapper.emitted('input')).toEqual([['move', [1, 0]], ['release']]);
  });

  it('se joue avec les boutons du bord, en diagonale aussi', async () => {
    const { wrapper, edge } = setup();
    await edge('Droite').trigger('pointerdown');
    await edge('Haut').trigger('pointerdown');
    await edge('Droite').trigger('pointerup');
    await edge('Haut').trigger('pointerup');
    expect(wrapper.emitted('input')).toEqual([
      ['move', [1, 0]],
      ['move', [0.71, -0.71]],
      ['move', [0, -1]],
      ['release'],
    ]);
  });

  it('se joue avec les flèches du clavier', async () => {
    const { wrapper, edge } = setup();
    const button = edge('Haut');
    await button.trigger('keydown', { key: 'ArrowLeft' });
    await button.trigger('keydown', { key: 'ArrowLeft' });
    await button.trigger('keyup', { key: 'ArrowLeft' });
    await button.trigger('keydown', { key: 'a' });
    await button.trigger('keyup', { key: 'a' });
    expect(wrapper.emitted('input')).toEqual([['move', [-1, 0]], ['release']]);
  });
});

describe('rendu du joystick', () => {
  it('empile le socle et le manche de la couleur d’accent', () => {
    const wrapper = mount(JoystickControl, {
      props: {
        component: { id: 'aim', kind: 'joystick', accent: 6, label: { fr: 'Viser', en: 'Aim' } },
      },
    });
    const [base, stick] = wrapper.findAll('img');
    expect(base!.attributes('srcset')).toContain('joystick/base');
    expect(stick!.attributes('srcset')).toContain('joystick/stick-pink');
  });
});
