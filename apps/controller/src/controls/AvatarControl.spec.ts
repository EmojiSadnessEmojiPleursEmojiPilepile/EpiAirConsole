import type { PublicPlayer } from '@capslock/protocol';
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { computed } from 'vue';
import { PLAYERS } from '../layout/players';
import AvatarControl from './AvatarControl.vue';

const avatar = { type: 'preset', id: 'square' } as const;
const players: PublicPlayer[] = [
  {
    playerId: 'p1',
    nickname: 'Zoé',
    avatar,
    color: 0,
    shape: 0,
    status: 'connected',
    simulated: false,
  },
  {
    playerId: 'p2',
    nickname: 'Max',
    avatar,
    color: 4,
    shape: 7,
    status: 'connected',
    simulated: false,
  },
];
const label = { fr: 'Joueur', en: 'Player' };

function setup(player?: string) {
  return mount(AvatarControl, {
    props: { component: { id: 'who', kind: 'avatar', label, player } },
    global: { provide: { [PLAYERS as symbol]: computed(() => ({ players, playerId: 'p1' })) } },
  });
}

describe('composant avatar', () => {
  it('montre le joueur de la manette sans id', () => {
    const wrapper = setup();
    expect(wrapper.get('figcaption').text()).toBe('Zoé');
    expect(wrapper.get('figure').attributes('aria-label')).toBe('Joueur');
  });

  it('montre un autre joueur avec son id', () => {
    expect(setup('p2').get('figcaption').text()).toBe('Max');
  });

  it('signale un joueur absent', () => {
    expect(setup('p9').text()).toContain('Joueur absent');
  });
});
