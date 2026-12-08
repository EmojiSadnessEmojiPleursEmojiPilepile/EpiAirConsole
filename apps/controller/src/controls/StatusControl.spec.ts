import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import StatusControl from './StatusControl.vue';

const component = {
  id: 'info',
  kind: 'status',
  area: 'top',
  label: { fr: 'Annonce', en: 'Announcement' },
} as const;

describe('annonce', () => {
  it('est une zone role="status" nommée', () => {
    const zone = mount(StatusControl, { props: { component } }).get('[role="status"]');
    expect(zone.attributes('aria-label')).toBe('Annonce');
    expect(zone.text()).toBe('');
  });

  it('montre le texte du message privé', async () => {
    const wrapper = mount(StatusControl, { props: { component } });
    await wrapper.setProps({ value: 'À toi de jouer' });
    expect(wrapper.get('[role="status"]').text()).toBe('À toi de jouer');
  });
});
