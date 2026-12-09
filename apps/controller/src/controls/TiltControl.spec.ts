import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SIMULATED } from '../device/simulated';
import TiltControl from './TiltControl.vue';

function setup(axes: 'both' | 'horizontal' | 'vertical' = 'both') {
  const wrapper = mount(TiltControl, {
    props: {
      component: { id: 'lean', kind: 'tilt', axes, label: { fr: 'Pencher', en: 'Lean' } },
    },
  });
  const button = (name: string) =>
    wrapper
      .findAll('button')
      .find((item) => item.attributes('aria-label') === name || item.text() === name);
  return { wrapper, button };
}

function tilt(beta: number, gamma: number): void {
  window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta, gamma }));
}

afterEach(() => vi.unstubAllGlobals());

describe('inclinaison', () => {
  it('sans capteur, le dit et garde les boutons', () => {
    vi.stubGlobal('DeviceOrientationEvent', undefined);
    const { wrapper } = setup();
    expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe('Pencher');
    expect(wrapper.text()).toContain('Capteur de mouvement indisponible');
    expect(wrapper.findAll('button').map((item) => item.attributes('aria-label'))).toEqual([
      'Pencher en avant',
      'Pencher à gauche',
      'Pencher à droite',
      'Pencher en arrière',
    ]);
  });

  it('se joue avec les boutons : [avant/arrière, gauche/droite]', async () => {
    vi.stubGlobal('DeviceOrientationEvent', undefined);
    const { wrapper, button } = setup();
    await button('Pencher en avant')!.trigger('pointerdown');
    await button('Pencher à droite')!.trigger('pointerdown');
    await button('Pencher en avant')!.trigger('pointerup');
    await button('Pencher à droite')!.trigger('pointerup');
    expect(wrapper.emitted('input')).toEqual([
      ['move', [-1, 0]],
      ['move', [-0.71, 0.71]],
      ['move', [0, 1]],
      ['move', [0, 0]],
    ]);
  });

  it('avec axes horizontal, garde les seuls boutons gauche et droite', async () => {
    vi.stubGlobal('DeviceOrientationEvent', undefined);
    const { wrapper, button } = setup('horizontal');
    expect(wrapper.findAll('button').map((item) => item.attributes('aria-label'))).toEqual([
      'Pencher à gauche',
      'Pencher à droite',
    ]);
    await button('Pencher à gauche')!.trigger('pointerdown');
    expect(wrapper.emitted('input')).toEqual([['move', [0, -1]]]);
  });

  it('avec axes vertical, n’envoie que l’avant et l’arrière du capteur', async () => {
    const { wrapper } = setup('vertical');
    tilt(0, 0);
    tilt(-30, 30);
    const moves = wrapper.emitted('input') ?? [];
    expect(moves.length).toBeGreaterThan(0);
    for (const [, [, side]] of moves as [string, [number, number]][]) expect(side).toBe(0);
    wrapper.unmount();
  });

  it('se joue avec les flèches du clavier', async () => {
    vi.stubGlobal('DeviceOrientationEvent', undefined);
    const { wrapper, button } = setup();
    const first = button('Pencher en avant')!;
    await first.trigger('keydown', { key: 'ArrowDown' });
    await first.trigger('keyup', { key: 'ArrowDown' });
    await first.trigger('keydown', { key: 'x' });
    expect(wrapper.emitted('input')).toEqual([
      ['move', [1, 0]],
      ['move', [0, 0]],
    ]);
  });

  it('envoie l’écart à la position de départ, et peut recentrer', async () => {
    vi.stubGlobal('DeviceOrientationEvent', class {});
    const { wrapper, button } = setup();
    tilt(40, 0);
    tilt(Number.NaN, 0);
    window.dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: null, gamma: 0 }));
    tilt(62.5, -45);
    await button('Recentrer')!.trigger('click');
    tilt(62.5, -45);
    expect(wrapper.emitted('input')).toEqual([
      ['move', [0.5, -1]],
      ['move', [0, 0]],
    ]);
    const remove = vi.spyOn(window, 'removeEventListener');
    wrapper.unmount();
    expect(remove).toHaveBeenCalledWith('deviceorientation', expect.any(Function));
  });

  it('ignore le capteur pendant que les boutons sont tenus', async () => {
    vi.stubGlobal('DeviceOrientationEvent', class {});
    const { wrapper, button } = setup();
    await button('Pencher à gauche')!.trigger('pointerdown');
    tilt(90, 90);
    expect(wrapper.emitted('input')).toEqual([['move', [0, -1]]]);
    wrapper.unmount();
  });

  it('sur iOS, demande « Autoriser les mouvements » après un appui', async () => {
    const requestPermission = vi.fn(() => Promise.resolve('granted'));
    vi.stubGlobal('DeviceOrientationEvent', { requestPermission });
    const { wrapper, button } = setup();
    expect(wrapper.text()).toContain('en penchant le téléphone');
    await button('Autoriser les mouvements')!.trigger('click');
    await flushPromises();
    expect(requestPermission).toHaveBeenCalled();
    expect(button('Autoriser les mouvements')).toBeUndefined();
    tilt(10, 10);
    tilt(10, 32.5);
    expect(wrapper.emitted('input')).toEqual([['move', [0, 0.5]]]);
    wrapper.unmount();
  });

  it('dans le simulateur, des curseurs remplacent le capteur', async () => {
    vi.stubGlobal('DeviceOrientationEvent', class {});
    const wrapper = mount(TiltControl, {
      props: {
        component: {
          id: 'lean',
          kind: 'tilt',
          axes: 'both',
          label: { fr: 'Pencher', en: 'Lean' },
        },
      },
      global: { provide: { [SIMULATED as symbol]: true } },
    });
    expect(wrapper.text()).not.toContain('Recentrer');
    const sliders = wrapper.findAll('input[type="range"]');
    expect(
      sliders.map((slider) => wrapper.get(`label[for="${slider.attributes('id')}"]`).text()),
    ).toEqual(['Avant (-1) ou arrière (1)', 'Gauche (-1) ou droite (1)']);
    await sliders[1]!.setValue('0.5');
    await sliders[0]!.setValue('-1');
    // Au plus 30 envois par seconde : la deuxième valeur part après un court délai.
    await new Promise((resolve) => setTimeout(resolve, 50));
    tilt(90, 90);
    expect(wrapper.emitted('input')).toEqual([
      ['move', [0, 0.5]],
      ['move', [-1, 0.5]],
    ]);
  });

  it('garde les boutons quand le joueur refuse', async () => {
    vi.stubGlobal('DeviceOrientationEvent', {
      requestPermission: () => Promise.resolve('denied'),
    });
    const { wrapper, button } = setup();
    await button('Autoriser les mouvements')!.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Utilise les boutons');
    expect(button('Pencher en avant')).toBeDefined();
  });
});
