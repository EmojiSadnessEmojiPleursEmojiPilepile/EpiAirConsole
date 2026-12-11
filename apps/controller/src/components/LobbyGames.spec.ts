import type { PublicPlayer } from '@capslock/protocol';
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import LobbyGames from './LobbyGames.vue';

const avatar = { type: 'preset', id: 'square' } as const;
const player = (playerId: string, nickname: string, color: number): PublicPlayer => ({
  playerId,
  nickname,
  avatar,
  color,
  shape: color,
  status: 'connected',
  simulated: false,
});
const players = [player('p1', 'Zoé', 0), player('p2', 'Malo', 1), player('p3', 'Inès', 2)];
const games = [
  {
    id: 'demo',
    name: { fr: 'Démo', en: 'Demo' },
    players: { min: 1, max: 4 },
    source: 'platform' as const,
  },
  {
    id: 'duel',
    name: { fr: 'Duel', en: 'Duel' },
    players: { min: 2, max: 2 },
    source: 'platform' as const,
  },
];

async function setup(props: Record<string, unknown> = {}, answer: string | null = null) {
  const run = vi.fn<(type: string, payload: unknown) => Promise<string | null>>(() =>
    Promise.resolve(answer),
  );
  const wrapper = mount(LobbyGames, {
    props: {
      players,
      playerId: 'p2',
      isHost: false,
      currentGameId: null,
      proposals: [],
      run,
      loadGames: () => Promise.resolve(games),
      ...props,
    },
  });
  await flushPromises();
  const game = (name: string) =>
    wrapper.findAll('button.game').find((b) => b.text().includes(name))!;
  return { wrapper, run, game };
}

describe('jeux du lobby', () => {
  it('affiche chaque jeu avec son nombre de joueurs', async () => {
    const { wrapper } = await setup();
    const texts = wrapper.findAll('button.game').map((b) => b.text());
    expect(texts[0]).toContain('Démo');
    expect(texts[0]).toContain('1 à 4 joueurs');
    expect(texts[1]).toContain('2 joueurs');
  });

  it('propose un jeu, puis retire la proposition', async () => {
    const { run, game } = await setup({ proposals: [{ playerId: 'p2', gameId: 'duel' }] });
    expect(game('Duel').attributes('aria-pressed')).toBe('true');
    await game('Duel').trigger('click');
    await game('Démo').trigger('click');
    expect(run.mock.calls).toEqual([
      ['game:propose', { gameId: null }],
      ['game:propose', { gameId: 'demo' }],
    ]);
  });

  it('montre qui propose chaque jeu', async () => {
    const { game } = await setup({
      proposals: [
        { playerId: 'p1', gameId: 'demo' },
        { playerId: 'p3', gameId: 'demo' },
      ],
    });
    expect(game('Démo').findAll('img')).toHaveLength(2);
    expect(game('Démo').text()).toContain('Proposé par Zoé, Inès');
    expect(game('Duel').findAll('img')).toHaveLength(0);
  });

  it("laisse l'hôte choisir et lancer un jeu", async () => {
    const { wrapper, run, game } = await setup({
      playerId: 'p1',
      isHost: true,
      currentGameId: 'duel',
    });
    expect(game('Duel').text()).toContain('(choisi)');
    await game('Démo').trigger('click');
    const launch = wrapper.findAll('button').find((b) => b.text() === 'Lancer la partie')!;
    await launch.trigger('click');
    expect(run.mock.calls).toEqual([
      ['game:select', { gameId: 'demo' }],
      ['game:launch', {}],
    ]);
  });

  it('ne montre le bouton de lancement qu’à l’hôte, après le choix', async () => {
    const hasLaunch = (w: { findAll: (s: string) => { text: () => string }[] }) =>
      w.findAll('button').some((b) => b.text() === 'Lancer la partie');
    expect(hasLaunch((await setup({ currentGameId: 'demo' })).wrapper)).toBe(false);
    expect(hasLaunch((await setup({ isHost: true })).wrapper)).toBe(false);
  });

  it('affiche le refus du serveur', async () => {
    const { wrapper, game } = await setup({}, 'Une partie est en cours.');
    await game('Démo').trigger('click');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe('Une partie est en cours.');
  });

  it('dit quand la liste des jeux manque', async () => {
    const { wrapper } = await setup({ loadGames: () => Promise.resolve(null) });
    expect(wrapper.text()).toContain('Liste des jeux indisponible.');
  });
});
