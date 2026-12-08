import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import TextControl from './TextControl.vue';

function setup() {
  return mount(TextControl, {
    props: {
      component: {
        id: 'answer',
        kind: 'text',
        area: 'center',
        maxLength: 30,
        label: { fr: 'Ta réponse', en: 'Your answer' },
      },
    },
  });
}

describe('saisie de texte', () => {
  it('a un champ lié à son label, avec la longueur maximale du jeu', () => {
    const wrapper = setup();
    const input = wrapper.get('input');
    expect(wrapper.get(`label[for="${input.attributes('id')}"]`).text()).toBe('Ta réponse');
    expect(input.attributes('maxlength')).toBe('30');
  });

  it('envoie submit avec le texte sans espaces autour, puis vide le champ', async () => {
    const wrapper = setup();
    await wrapper.get('input').setValue('  Paris ');
    await wrapper.get('form').trigger('submit');
    expect(wrapper.emitted('input')).toEqual([['submit', 'Paris']]);
    expect((wrapper.get('input').element as HTMLInputElement).value).toBe('');
  });

  it('n’envoie pas un texte vide', async () => {
    const wrapper = setup();
    await wrapper.get('input').setValue('   ');
    await wrapper.get('form').trigger('submit');
    expect(wrapper.emitted('input')).toBeUndefined();
  });
});
