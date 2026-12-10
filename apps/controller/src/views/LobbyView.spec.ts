import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import LobbyView from './LobbyView.vue';

const avatar = { type: 'preset', id: 'square' } as const;
const players = [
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
    color: 1,
    shape: 1,
    status: 'disconnected',
    simulated: false,
  },
] as const;

function setup(roomState: 'lobby' | 'in-game' | 'results' = 'lobby', hostPlayerId = 'p1') {
  return mount(LobbyView, {
    props: {
      players: [...players],
      playerId: 'p1',
      hostPlayerId,
      roomState,
      devMode: false,
      chat: [],
      sendChat: () => Promise.resolve(null),
      sendProfile: () => Promise.resolve(null),
      currentGameId: null,
      proposals: [],
      run: () => Promise.resolve(null),
    },
  });
}

describe('salon', () => {
  it('affiche chaque joueur avec son avatar et son pseudo', () => {
    const items = setup().findAll('li');
    expect(items.map((item) => item.text())).toEqual(['Zoé (toi, hôte)', 'Max (déconnecté)']);
    expect(items[0]!.get('img.player-avatar').attributes('alt')).toBe('');
  });

  it("dit au joueur qu'il est l'hôte", () => {
    expect(setup().text()).toContain("Tu es l'hôte du salon.");
    expect(setup('lobby', 'p2').text()).not.toContain("Tu es l'hôte du salon.");
  });

  it("donne le mode développeur à l'hôte seulement", async () => {
    const host = setup();
    await host.get('input[type="checkbox"]').setValue(true);
    expect(host.emitted('dev-mode')).toEqual([[true]]);
    expect(setup('lobby', 'p2').find('input[type="checkbox"]').exists()).toBe(false);
  });

  it.each([
    ['lobby', "En attente du lancement d'une partie."],
    ['in-game', 'Partie en cours. La manette arrive.'],
    ['results', 'Partie terminée.'],
  ] as const)('annonce l’état %s du salon', (state, text) => {
    expect(setup(state).get('[role="status"]').text()).toBe(text);
  });
});
