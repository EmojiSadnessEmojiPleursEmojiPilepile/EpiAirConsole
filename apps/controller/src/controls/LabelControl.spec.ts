import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import LabelControl from './LabelControl.vue';

const component = {
  id: 'role',
  kind: 'label',
  area: 'top',
  label: { fr: 'Ton rôle', en: 'Your role' },
  text: { fr: 'Villageois', en: 'Villager' },
} as const;

describe('texte affiché', () => {
  it('montre le texte de la disposition, avec un nom accessible', () => {
    const wrapper = mount(LabelControl, { props: { component } });
    expect(wrapper.get('section').attributes('aria-label')).toBe('Ton rôle');
    expect(wrapper.text()).toBe('Villageois');
  });

  it('montre le texte du message privé à la place', () => {
    const wrapper = mount(LabelControl, { props: { component, value: 'Loup' } });
    expect(wrapper.text()).toBe('Loup');
  });

  it('reste vide sans texte ni message privé', () => {
    const wrapper = mount(LabelControl, {
      props: { component: { ...component, text: undefined }, value: 42 },
    });
    expect(wrapper.text()).toBe('');
  });
});
