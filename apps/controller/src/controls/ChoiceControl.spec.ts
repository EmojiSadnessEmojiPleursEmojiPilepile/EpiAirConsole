import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ChoiceControl from './ChoiceControl.vue';

function setup() {
  return mount(ChoiceControl, {
    props: {
      component: {
        id: 'vote',
        kind: 'choice',
        label: { fr: 'Ton vote', en: 'Your vote' },
        choices: [
          { id: 'red', label: { fr: 'Rouge', en: 'Red' } },
          { id: 'blue', label: { fr: 'Bleu', en: 'Blue' } },
        ],
      },
    },
  });
}

describe('choix multiple', () => {
  it('est un groupe de boutons radio nommé par sa légende', () => {
    const wrapper = setup();
    expect(wrapper.get('legend').text()).toBe('Ton vote');
    const radios = wrapper.findAll('input[type="radio"]');
    expect(radios).toHaveLength(2);
    for (const radio of radios) {
      expect(wrapper.find(`label[for="${radio.attributes('id')}"]`).exists()).toBe(true);
    }
  });

  it('envoie submit avec le choix coché', async () => {
    const wrapper = setup();
    await wrapper.findAll('input[type="radio"]')[1]!.setValue(true);
    await wrapper.get('form').trigger('submit');
    expect(wrapper.emitted('input')).toEqual([['submit', 'blue']]);
  });

  it('n’envoie rien sans choix', async () => {
    const wrapper = setup();
    expect(wrapper.get('button').attributes('disabled')).toBeDefined();
    await wrapper.get('form').trigger('submit');
    expect(wrapper.emitted('input')).toBeUndefined();
  });
});

describe('rendu du choix', () => {
  it('remplit la puce du choix coché', async () => {
    const wrapper = setup();
    const dots = () => wrapper.findAll('img.dot').map((image) => image.attributes('srcset'));
    expect(dots().every((source) => source?.includes('choice/empty'))).toBe(true);
    await wrapper.findAll('input[type="radio"]')[1]!.setValue(true);
    expect(dots()[0]).toContain('choice/empty');
    expect(dots()[1]).toContain('choice/chosen-red');
  });
});
