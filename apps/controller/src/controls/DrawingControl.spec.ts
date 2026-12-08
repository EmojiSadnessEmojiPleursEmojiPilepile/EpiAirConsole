import { STROKE_MAX_POINTS } from '@capslock/protocol';
import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DrawingControl from './DrawingControl.vue';
import { giveBox } from './test-box';

// jsdom n'a pas de canvas : un faux contexte 2D suffit.
const context = {
  clearRect: vi.fn(),
  beginPath: vi.fn(),
  moveTo: vi.fn(),
  lineTo: vi.fn(),
  stroke: vi.fn(),
};

function setup() {
  const wrapper = mount(DrawingControl, {
    props: {
      component: {
        id: 'draw',
        kind: 'drawing',
        area: 'center',
        label: { fr: 'Dessin', en: 'Draw' },
      },
    },
  });
  const canvas = wrapper.get('canvas');
  giveBox(canvas);
  const button = (name: string) => wrapper.findAll('button').find((item) => item.text() === name)!;
  return { wrapper, canvas, button };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('dessin', () => {
  it('a une zone nommée et une description textuelle facultative', () => {
    const { wrapper, canvas } = setup();
    expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe('Dessin');
    expect(canvas.attributes('aria-label')).toBe('Zone de dessin');
    const input = wrapper.get('input');
    expect(wrapper.get(`label[for="${input.attributes('id')}"]`).text()).toContain('facultative');
  });

  it('envoie les points du trait par paquets toutes les 50 ms, sans coupure', async () => {
    const { wrapper, canvas } = setup();
    await canvas.trigger('pointerdown', { clientX: 10, clientY: 10 });
    await canvas.trigger('pointermove', { clientX: 20, clientY: 20 });
    vi.advanceTimersByTime(50);
    await canvas.trigger('pointermove', { clientX: 130, clientY: 30 });
    vi.advanceTimersByTime(50);
    await canvas.trigger('pointerup');
    expect(wrapper.emitted('input')).toEqual([
      [
        'stroke',
        [
          [0.1, 0.1],
          [0.2, 0.2],
        ],
      ],
      [
        'stroke',
        [
          [0.2, 0.2],
          [1, 0.3],
        ],
      ],
    ]);
    expect(context.lineTo).toHaveBeenCalled();
  });

  it('envoie un toucher seul comme un trait d’un point', async () => {
    const { wrapper, canvas } = setup();
    await canvas.trigger('pointerdown', { clientX: 10, clientY: 10 });
    await canvas.trigger('pointerdown', { clientX: 90, clientY: 90 });
    await canvas.trigger('pointerup');
    await canvas.trigger('pointercancel');
    await canvas.trigger('pointermove', { clientX: 50, clientY: 50 });
    expect(wrapper.emitted('input')).toEqual([['stroke', [[0.1, 0.1]]]]);
  });

  it(`coupe un trait trop long en paquets de ${STROKE_MAX_POINTS} points`, async () => {
    const { wrapper, canvas } = setup();
    await canvas.trigger('pointerdown', { clientX: 0, clientY: 0 });
    for (let i = 1; i < STROKE_MAX_POINTS; i += 1) {
      await canvas.trigger('pointermove', { clientX: i % 100, clientY: 0 });
    }
    const strokes = wrapper.emitted('input')!;
    expect(strokes).toHaveLength(1);
    expect((strokes[0]![1] as unknown[]).length).toBe(STROKE_MAX_POINTS);
    await canvas.trigger('pointermove', { clientX: 50, clientY: 50 });
    await canvas.trigger('pointerup');
    expect(wrapper.emitted('input')![1]).toEqual([
      'stroke',
      [
        [0.99, 0],
        [0.5, 0.5],
      ],
    ]);
  });

  it('redessine les traits quand la taille du canvas change', async () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          observers.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    const { canvas } = setup();
    await canvas.trigger('pointerdown', { clientX: 10, clientY: 10 });
    await canvas.trigger('pointermove', { clientX: 20, clientY: 20 });
    await canvas.trigger('pointerup');
    context.lineTo.mockClear();
    observers[0]!([], {} as ResizeObserver);
    expect(context.lineTo).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('efface le dessin', async () => {
    const { wrapper, button } = setup();
    await button('Effacer').trigger('click');
    expect(wrapper.emitted('input')).toEqual([['clear']]);
    expect(context.clearRect).toHaveBeenCalled();
  });

  it('valide le dessin avec sa description, ou sans', async () => {
    const { wrapper } = setup();
    await wrapper.get('form').trigger('submit');
    await wrapper.get('input').setValue('  un chat  ');
    await wrapper.get('form').trigger('submit');
    expect(wrapper.emitted('input')).toEqual([
      ['submit', undefined],
      ['submit', 'un chat'],
    ]);
  });

  it('arrête l’envoi quand il disparaît', async () => {
    const { wrapper, canvas } = setup();
    await canvas.trigger('pointerdown', { clientX: 10, clientY: 10 });
    expect(vi.getTimerCount()).toBe(1);
    wrapper.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
