import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import ConnectionStatus from './ConnectionStatus.vue';

describe('état de la connexion', () => {
  it('garde une zone vide quand la manette est connectée', () => {
    const zone = mount(ConnectionStatus, { props: { connected: true } }).get('[role="status"]');
    expect(zone.text()).toBe('');
  });

  it('annonce la coupure', () => {
    const zone = mount(ConnectionStatus, { props: { connected: false } }).get('[role="status"]');
    expect(zone.text()).toBe('Connexion perdue. Reconnexion en cours…');
  });
});
