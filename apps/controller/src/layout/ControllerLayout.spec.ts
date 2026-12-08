import type { Component, Layout } from '@capslock/protocol';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ControllerLayout from './ControllerLayout.vue';

const label = (fr: string) => ({ fr, en: fr });

const layout: Layout = {
  id: 'main',
  orientation: 'landscape',
  components: [
    { id: 'move', kind: 'dpad', area: 'left', axes: 'horizontal', label: label('Déplacement') },
    { id: 'jump', kind: 'button', area: 'right', label: label('Sauter') },
    { id: 'info', kind: 'status', area: 'top', label: label('Annonce') },
    { id: 'aim', kind: 'joystick', area: 'center', label: label('Viser') },
    // Composant d'une version plus récente du protocole.
    {
      id: 'later',
      kind: 'hologram',
      area: 'bottom',
      label: label('Plus tard'),
    } as unknown as Component,
  ],
};

function setup(privateValues: Record<string, unknown> = {}) {
  return mount(ControllerLayout, { props: { layout, privateValues } });
}

describe('disposition de la manette', () => {
  it('place chaque composant dans la rangée et la colonne de sa zone', () => {
    const wrapper = setup();
    const placeOf = (id: string) => {
      const cell = wrapper.get(`[data-component="${id}"]`).element.closest('.cell')!;
      const row = cell.closest('.row')!;
      return [row.className.match(/row-(\d)/)![1], cell.className.match(/column-(\w+)/)![1]];
    };
    expect(placeOf('move')).toEqual(['2', 'left']);
    expect(placeOf('jump')).toEqual(['2', 'right']);
    expect(placeOf('aim')).toEqual(['2', 'center']);
    expect(placeOf('info')).toEqual(['1', 'all']);
  });

  it("suit l'orientation de la disposition", () => {
    expect(setup().get('main').classes()).toContain('orientation-landscape');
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
