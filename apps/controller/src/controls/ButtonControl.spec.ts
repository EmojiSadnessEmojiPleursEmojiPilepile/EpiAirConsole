import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ButtonControl from './ButtonControl.vue';

const component = {
  id: 'jump',
  kind: 'button',
  label: { fr: 'Sauter', en: 'Jump' },
} as const;

function setup() {
  return mount(ButtonControl, { props: { component } });
}

describe('bouton', () => {
  it('a pour nom accessible le texte du jeu', () => {
    const button = setup().get('button');
    expect(button.text()).toBe('Sauter');
    expect(button.attributes('type')).toBe('button');
  });

  it('envoie down à l’appui et up au relâchement du doigt', async () => {
    const wrapper = setup();
    const button = wrapper.get('button');
    await button.trigger('pointerdown', { pointerId: 1 });
    await button.trigger('pointerup', { pointerId: 1 });
    await button.trigger('click');
    expect(wrapper.emitted('input')).toEqual([['down'], ['up']]);
  });

  it('envoie up quand le navigateur annule le geste', async () => {
    const wrapper = setup();
    const button = wrapper.get('button');
    await button.trigger('pointerdown');
    await button.trigger('pointercancel');
    expect(wrapper.emitted('input')).toEqual([['down'], ['up']]);
  });

  it('marche au clavier avec Espace, sans répéter l’appui', async () => {
    const wrapper = setup();
    const button = wrapper.get('button');
    await button.trigger('keydown', { key: ' ' });
    await button.trigger('keydown', { key: ' ', repeat: true });
    await button.trigger('keyup', { key: ' ' });
    expect(wrapper.emitted('input')).toEqual([['down'], ['up']]);
  });

  it('marche au clavier avec Entrée et ignore les autres touches', async () => {
    const wrapper = setup();
    const button = wrapper.get('button');
    await button.trigger('keydown', { key: 'a' });
    await button.trigger('keydown', { key: 'Enter' });
    await button.trigger('keyup', { key: 'Enter' });
    await button.trigger('keyup', { key: 'a' });
    expect(wrapper.emitted('input')).toEqual([['down'], ['up']]);
  });

  it('envoie un appui complet quand un lecteur d’écran active le bouton', async () => {
    const wrapper = setup();
    await wrapper.get('button').trigger('click');
    expect(wrapper.emitted('input')).toEqual([['down'], ['up']]);
  });

  it('relâche le bouton quand il perd le focus', async () => {
    const wrapper = setup();
    const button = wrapper.get('button');
    await button.trigger('keydown', { key: ' ' });
    await button.trigger('blur');
    await button.trigger('blur');
    expect(wrapper.emitted('input')).toEqual([['down'], ['up']]);
  });
});

describe('bouton après un geste annulé', () => {
  it('accepte ensuite l’activation par un lecteur d’écran', async () => {
    const wrapper = mount(ButtonControl, { props: { component } });
    const button = wrapper.get('button');
    await button.trigger('pointerdown');
    await button.trigger('pointercancel');
    await button.trigger('click');
    expect(wrapper.emitted('input')).toEqual([['down'], ['up'], ['down'], ['up']]);
  });
});

describe('rendu du bouton', () => {
  it('est une touche de la couleur d’accent, enfoncée pendant l’appui', async () => {
    const wrapper = mount(ButtonControl, { props: { component: { ...component, accent: 3 } } });
    const button = wrapper.get('button');
    expect(button.classes()).toContain('key-skin');
    expect(button.attributes('style')).toContain('key/rest-green');
    await button.trigger('pointerdown');
    expect(button.classes()).toContain('held');
    await button.trigger('pointerup');
    expect(button.classes()).not.toContain('held');
  });
});
