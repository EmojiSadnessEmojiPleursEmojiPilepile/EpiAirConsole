import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import CardsControl from './CardsControl.vue';

const component = {
  id: 'hand',
  kind: 'cards',
  spread: 'hand',
  label: { fr: 'Ta main', en: 'Your hand' },
} as const;

const value = [
  { id: 'a', text: 'As de cœur' },
  { id: 'b', text: 'Roi de pique', image: 'cards/spade-king' },
  { id: 'c', faceDown: true },
];

describe('cartes', () => {
  it('est une section nommée par son titre', () => {
    const wrapper = mount(CardsControl, { props: { component } });
    const title = wrapper.get('h2');
    expect(title.text()).toBe('Ta main');
    expect(wrapper.get('section').attributes('aria-labelledby')).toBe(title.attributes('id'));
    expect(wrapper.text()).toContain('Aucune carte.');
  });

  it('montre les cartes de face, avec image et texte alternatif, ou de dos', () => {
    const wrapper = mount(CardsControl, { props: { component, value } });
    const cards = wrapper.findAll('button.card');
    expect(cards[0]!.text()).toBe('As de cœur');
    expect(cards[0]!.get('img.background').attributes('srcset')).toContain('card/face-red@1x');
    expect(cards[1]!.get('.art img').attributes()).toMatchObject({
      src: '/assets/bank/cards/spade-king@1x.webp',
      alt: 'Roi de pique',
    });
    expect(cards[2]!.classes()).toContain('face-down');
    expect(cards[2]!.text()).toBe('Carte face cachée');
    expect(cards[2]!.get('img.background').attributes('srcset')).toContain('card/back-red@1x');
  });

  it('montre une seule carte en grand', () => {
    const single = { ...component, spread: 'single' } as const;
    const wrapper = mount(CardsControl, { props: { component: single, value: [value[0]] } });
    expect(wrapper.get('section').classes()).toContain('spread-single');
  });

  it('choisit une carte au premier appui et la joue au second', async () => {
    const wrapper = mount(CardsControl, { props: { component, value } });
    const [first, second] = wrapper.findAll('button.card');
    await first!.trigger('click');
    expect(first!.attributes('aria-pressed')).toBe('true');
    expect(wrapper.get('.hint').text()).toContain('Touche-la encore');
    await second!.trigger('click');
    await second!.trigger('click');
    expect(wrapper.emitted('input')).toEqual([
      ['select', 'a'],
      ['select', 'b'],
      ['play', 'b'],
    ]);
    expect(second!.attributes('aria-pressed')).toBe('false');
  });

  it('oublie le choix quand la carte quitte la main', async () => {
    const wrapper = mount(CardsControl, { props: { component, value } });
    await wrapper.findAll('button.card')[0]!.trigger('click');
    await wrapper.setProps({ value: value.slice(1) });
    expect(wrapper.findAll('[aria-pressed="true"]')).toHaveLength(0);
  });

  it('ignore une valeur invalide', () => {
    const wrapper = mount(CardsControl, { props: { component, value: [{ id: 'a' }] } });
    expect(wrapper.text()).toContain('Aucune carte.');
  });
});
