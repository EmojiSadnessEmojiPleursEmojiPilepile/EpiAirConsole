import { describe, expect, it } from 'vitest';
import { ASSETS_URL, DEFAULT_ACCESSIBILITY, buildGameState, toAck } from './game-state';

const player = {
  playerId: 'p1',
  nickname: 'Zoé',
  avatar: { type: 'preset', id: 'robot-01' },
  color: 0,

  shape: 0,
  status: 'connected',
  simulated: false,
} as const;

describe('buildGameState', () => {
  it('donne les options de chaque joueur, ou les options par défaut', () => {
    const large = { ...DEFAULT_ACCESSIBILITY, textSize: 'large' as const };
    const state = buildGameState({
      players: [player, { ...player, playerId: 'p2' }],
      hostPlayerId: 'p1',
      locale: 'en',
      accessibility: { p2: large },
    });
    expect(state).toEqual({
      players: [player, { ...player, playerId: 'p2' }],
      hostPlayerId: 'p1',
      locale: 'en',
      accessibility: {
        room: DEFAULT_ACCESSIBILITY,
        players: { p1: DEFAULT_ACCESSIBILITY, p2: large },
      },
      assetsUrl: ASSETS_URL,
    });
  });

  it('rend un état que postMessage peut copier, même avec des objets réactifs', () => {
    const reactive = new Proxy({ ...player, avatar: new Proxy({ ...player.avatar }, {}) }, {});
    const state = buildGameState({
      players: [reactive],
      hostPlayerId: null,
      locale: 'fr',
      accessibility: {},
    });
    expect(() => structuredClone(state)).not.toThrow();
    expect(state.players[0]).toEqual(player);
  });
});

describe('toAck', () => {
  it('lit une réponse acceptée', () => {
    expect(toAck({ ok: true, data: { a: 1 } })).toEqual({ ok: true, data: { a: 1 } });
    expect(toAck({ ok: true })).toEqual({ ok: true, data: {} });
  });

  it('lit une réponse refusée', () => {
    const error = { code: 'forbidden', message: 'Non.' };
    expect(toAck({ ok: false, error })).toEqual({ ok: false, error });
  });

  it('transforme une réponse illisible en erreur interne', () => {
    expect(toAck('oui')).toMatchObject({ ok: false, error: { code: 'internal' } });
    expect(toAck({ ok: false, error: 'x' })).toMatchObject({
      ok: false,
      error: { code: 'internal' },
    });
  });
});
