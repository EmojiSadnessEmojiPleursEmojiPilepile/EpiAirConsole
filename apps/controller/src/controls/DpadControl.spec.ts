import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import DpadControl from './DpadControl.vue';

function setup(axes: 'horizontal' | 'vertical' | 'both' = 'both') {
  return mount(DpadControl, {
    props: {
      component: {
        id: 'move',
        kind: 'dpad',
        axes,
        label: { fr: 'Déplacement', en: 'Move' },
      },
    },
  });
}

describe('croix directionnelle', () => {
  it('est un groupe nommé de quatre boutons nommés', () => {
    const wrapper = setup();
    expect(wrapper.get('[role="group"]').attributes('aria-label')).toBe('Déplacement');
    expect(wrapper.findAll('button').map((button) => button.attributes('aria-label'))).toEqual([
      'Haut',
      'Gauche',
      'Droite',
      'Bas',
    ]);
  });

  it('montre seulement les directions de son axe', () => {
    expect(
      setup('horizontal')
        .findAll('button')
        .map((b) => b.attributes('aria-label')),
    ).toEqual(['Gauche', 'Droite']);
    expect(
      setup('vertical')
        .findAll('button')
        .map((b) => b.attributes('aria-label')),
    ).toEqual(['Haut', 'Bas']);
  });

  it('envoie down et up avec la direction touchée', async () => {
    const wrapper = setup();
    const left = wrapper.findAll('button')[1]!;
    await left.trigger('pointerdown');
    await left.trigger('pointerup');
    expect(wrapper.emitted('input')).toEqual([
      ['down', 'left'],
      ['up', 'left'],
    ]);
  });

  it('se joue avec les flèches du clavier', async () => {
    const wrapper = setup();
    const up = wrapper.findAll('button')[0]!;
    await up.trigger('keydown', { key: 'ArrowRight' });
    await up.trigger('keydown', { key: 'ArrowRight' });
    await up.trigger('keyup', { key: 'ArrowRight' });
    expect(wrapper.emitted('input')).toEqual([
      ['down', 'right'],
      ['up', 'right'],
    ]);
  });

  it('ignore les flèches hors de son axe et les autres touches', async () => {
    const wrapper = setup('horizontal');
    const left = wrapper.findAll('button')[0]!;
    await left.trigger('keydown', { key: 'ArrowUp' });
    await left.trigger('keyup', { key: 'ArrowUp' });
    await left.trigger('keydown', { key: 'x' });
    expect(wrapper.emitted('input')).toBeUndefined();
  });
});

describe('rendu de la croix', () => {
  it('pose le socle des axes, puis passe la flèche enfoncée au rendu « appuyé »', async () => {
    const wrapper = mount(DpadControl, {
      props: {
        component: {
          id: 'move',
          kind: 'dpad',
          axes: 'horizontal',
          accent: 5,
          label: { fr: 'Déplacement', en: 'Move' },
        },
      },
    });
    const sources = () => wrapper.findAll('img').map((image) => image.attributes('srcset'));
    expect(sources()[0]).toContain('dpad/base-horizontal');
    expect(sources()).toHaveLength(3);
    await wrapper.findAll('button')[0]!.trigger('pointerdown');
    expect(sources()[1]).toContain('dpad/left-pressed-violet');
    expect(sources()[2]).toContain('dpad/right-rest-violet');
  });
});
