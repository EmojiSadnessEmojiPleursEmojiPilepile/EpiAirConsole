import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CardsControl from './CardsControl.vue';

const component = {
  id: 'hand',
  kind: 'cards',
  area: 'bottom',
  label: { fr: 'Ta main', en: 'Your hand' },
} as const;

describe('cartes privées', () => {
  it('est une section nommée par son titre', () => {
    const wrapper = mount(CardsControl, { props: { component } });
    const title = wrapper.get('h2');
    expect(title.text()).toBe('Ta main');
    expect(wrapper.get('section').attributes('aria-labelledby')).toBe(title.attributes('id'));
    expect(wrapper.text()).toContain('Aucune carte.');
  });

  it('liste les cartes du message privé', () => {
    const value = [
      { id: 'a', text: 'As de cœur' },
      { id: 'b', text: 'Roi de pique' },
    ];
    const wrapper = mount(CardsControl, { props: { component, value } });
    expect(wrapper.findAll('li').map((li) => li.text())).toEqual(['As de cœur', 'Roi de pique']);
  });

  it('ignore une valeur invalide', () => {
    const wrapper = mount(CardsControl, { props: { component, value: [{ id: 'a' }] } });
    expect(wrapper.findAll('li')).toHaveLength(0);
  });
});
