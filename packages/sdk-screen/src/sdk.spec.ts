import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeConsole, FakeWindow, gameState, player } from '../test/fake-console.ts';
import { ErrorReporter } from './error-reporter.ts';
import { Sdk } from './sdk.ts';

const zoe = { ...player };
const max = { ...player, playerId: 'p2', nickname: 'Max', color: 1, shape: 1 };
const large = { ...gameState().accessibility.room, textSize: 'large' as const };
const layout = {
  id: 'main',
  portrait: { columns: 1, rows: 1, positions: { jump: { x: 0, y: 0, w: 1, h: 1 } } },
  components: [{ id: 'jump', kind: 'button' as const, label: { fr: 'Sauter', en: 'Jump' } }],
};

let fake: FakeConsole;
let sdk: Sdk;

beforeEach(() => {
  fake = new FakeConsole();
  const state = gameState();
  state.players.push({ ...max });
  state.accessibility.players.p2 = { ...state.accessibility.room };
  sdk = new Sdk(fake.gamePort, 1, state, new ErrorReporter(new FakeWindow()));
});

afterEach(() => fake.close());

describe('état du salon', () => {
  it('players.list donne une copie des joueurs', () => {
    const list = sdk.players.list();
    expect(list).toEqual([zoe, max]);
    list[0]!.nickname = 'Autre';
    expect(sdk.players.list()[0]?.nickname).toBe('Zoé');
  });

  it('accessibility.get et accessibility.room donnent les options', () => {
    expect(sdk.accessibility.get('p1')).toEqual(gameState().accessibility.players.p1);
    expect(sdk.accessibility.get('inconnu')).toBeUndefined();
    expect(sdk.accessibility.room()).toEqual(gameState().accessibility.room);
  });

  it('player-left retire le joueur et donne le joueur parti', async () => {
    const onLeft = vi.fn();
    sdk.on('player-left', onLeft);
    fake.send({ type: 'player:left', payload: { playerId: 'p2', reason: 'kicked' } });
    fake.send({ type: 'player:left', payload: { playerId: 'inconnu', reason: 'left' } });
    await vi.waitFor(() => expect(onLeft).toHaveBeenCalledWith(max, 'kicked'));
    expect(onLeft).toHaveBeenCalledOnce();
    expect(sdk.players.list()).toEqual([zoe]);
    expect(sdk.accessibility.get('p2')).toBeUndefined();
  });

  it('host-changed met à jour l’hôte', async () => {
    const onHost = vi.fn();
    sdk.on('host-changed', onHost);
    fake.send({ type: 'room:host-changed', payload: { hostPlayerId: 'p2' } });
    await vi.waitFor(() => expect(onHost).toHaveBeenCalledWith(max));
    expect(sdk.state.hostPlayerId).toBe('p2');
    fake.send({ type: 'room:host-changed', payload: { hostPlayerId: 'inconnu' } });
    await vi.waitFor(() => expect(onHost).toHaveBeenLastCalledWith(null));
  });

  it('accessibility-changed met à jour les options du joueur', async () => {
    const onChange = vi.fn();
    sdk.on('accessibility-changed', onChange);
    fake.send({ type: 'accessibility:changed', payload: { playerId: 'p1', options: large } });
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledWith('p1', large));
    expect(sdk.accessibility.get('p1')).toEqual(large);
  });
});

describe('requêtes de la console', () => {
  it('onPlayerJoin répond et ajoute le joueur accepté', async () => {
    const newcomer = { ...player, playerId: 'p3', nickname: 'Léa' };
    sdk.onPlayerJoin(async (joining) => ({ accept: joining.playerId === 'p3', layout }));
    fake.send({ id: 0, type: 'player:join', payload: { player: newcomer } });
    expect(await fake.next()).toEqual({ re: 0, ok: true, data: { accept: true, layout } });
    expect(sdk.players.list().map(({ playerId }) => playerId)).toEqual(['p1', 'p2', 'p3']);
  });

  it('onPlayerJoin peut refuser un joueur', async () => {
    sdk.onPlayerJoin(() => ({ accept: false }));
    fake.send({ id: 0, type: 'player:join', payload: { player: { ...player, playerId: 'p3' } } });
    expect(await fake.next()).toEqual({ re: 0, ok: true, data: { accept: false } });
    expect(sdk.players.list()).toHaveLength(2);
  });

  it('onPlayerResume répond et garde le joueur à sa place', async () => {
    sdk.onPlayerResume(() => ({ layout }));
    const back = { ...max, status: 'connected' as const, nickname: 'Max2' };
    fake.send({ id: 1, type: 'player:resume', payload: { player: back } });
    expect(await fake.next()).toEqual({ re: 1, ok: true, data: { layout } });
    expect(sdk.players.list()).toEqual([zoe, back]);
  });
});

describe('événements reçus', () => {
  it('input donne chaque action des joueurs', async () => {
    const onInput = vi.fn();
    sdk.on('input', onInput);
    fake.send({
      type: 'player:input',
      payload: { playerId: 'p1', c: 'jump', k: 'down', t: 12 },
    });
    await vi.waitFor(() =>
      expect(onInput).toHaveBeenCalledWith('p1', { c: 'jump', k: 'down', t: 12 }),
    );
  });

  it('paused, resumed et error', async () => {
    const onPaused = vi.fn();
    const onResumed = vi.fn();
    const onError = vi.fn();
    sdk.on('paused', onPaused);
    sdk.on('resumed', onResumed);
    sdk.on('error', onError);
    const refused = { code: 'rate-limited', about: 'player:haptics', message: 'Trop vite.' };
    fake.send({ type: 'match:paused', payload: {} });
    fake.send({ type: 'match:resumed', payload: {} });
    fake.send({ type: 'sdk:error', payload: refused });
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(refused));
    expect(onPaused).toHaveBeenCalledOnce();
    expect(onResumed).toHaveBeenCalledOnce();
  });

  it('on rend une fonction qui retire le gestionnaire', async () => {
    const onInput = vi.fn();
    const off = sdk.on('input', onInput);
    off();
    const onPaused = vi.fn();
    sdk.on('paused', onPaused);
    fake.send({ type: 'player:input', payload: { playerId: 'p1', c: 'jump', k: 'up', t: 1 } });
    fake.send({ type: 'match:paused', payload: {} });
    await vi.waitFor(() => expect(onPaused).toHaveBeenCalled());
    expect(onInput).not.toHaveBeenCalled();
  });
});

describe('banque d’assets', () => {
  it('donne l’adresse d’une image à partir de son identifiant', () => {
    expect(sdk.assets.url('avatar/star-red')).toBe('/assets/bank/avatar/star-red@1x.webp');
    expect(sdk.assets.url('avatar/star-red', 3)).toBe('/assets/bank/avatar/star-red@3x.webp');
    expect(sdk.assets.srcset('icon/crown')).toBe(
      '/assets/bank/icon/crown@1x.webp 1x, /assets/bank/icon/crown@2x.webp 2x, /assets/bank/icon/crown@3x.webp 3x',
    );
  });
});

describe('requêtes du jeu', () => {
  async function answer(data: unknown = {}) {
    const request = (await fake.next()) as { id: number };
    fake.send({ re: request.id, ok: true, data });
    return request;
  }

  it('controllers.set envoie la manette à tous ou à des joueurs', async () => {
    const all = sdk.controllers.set(layout);
    expect(await answer()).toEqual({
      id: 0,
      type: 'controller:set',
      payload: { target: 'all', layout },
    });
    await expect(all).resolves.toBeUndefined();
    const some = sdk.controllers.set(layout, { to: ['p2'] });
    expect(await answer()).toMatchObject({ payload: { target: ['p2'], layout } });
    await some;
  });

  it('controllers.state grise ou met en avant un composant', async () => {
    const state = sdk.controllers.state('jump', 'disabled', { to: ['p1'] });
    expect(await answer()).toEqual({
      id: 0,
      type: 'controller:state',
      payload: { target: ['p1'], component: 'jump', state: 'disabled' },
    });
    await expect(state).resolves.toBeUndefined();
  });

  it('match.end envoie les résultats', async () => {
    const results = [{ playerId: 'p1', score: 10, rank: 1 }];
    const end = sdk.match.end(results);
    expect(await answer()).toMatchObject({ type: 'match:end', payload: { results } });
    await expect(end).resolves.toBeUndefined();
  });

  it('achievements.unlock rejette la promesse si la console refuse', async () => {
    const unlock = sdk.achievements.unlock('p1', 'first-blood');
    expect(await fake.next()).toEqual({
      id: 0,
      type: 'achievement:unlock',
      payload: { playerId: 'p1', achievementId: 'first-blood' },
    });
    fake.send({ re: 0, ok: false, error: { code: 'forbidden', message: 'Non.' } });
    await expect(unlock).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('événements du jeu', () => {
  it.each([
    [
      'sendPrivate',
      () => sdk.sendPrivate('p1', { component: 'hand', value: [] }),
      { type: 'player:private', payload: { playerId: 'p1', component: 'hand', value: [] } },
    ],
    [
      'vibrate',
      () => sdk.vibrate('p1', [100, 50, 100]),
      { type: 'player:haptics', payload: { playerId: 'p1', pattern: [100, 50, 100] } },
    ],
    ['match.ready', () => sdk.match.ready(), { type: 'match:ready', payload: {} }],
    ['match.pause', () => sdk.match.pause(), { type: 'match:pause', payload: {} }],
    ['match.resume', () => sdk.match.resume(), { type: 'match:resume', payload: {} }],
    [
      'match.crash',
      () => sdk.match.crash('boum'),
      { type: 'match:crashed', payload: { reason: 'boum' } },
    ],
    ['turns.set', () => sdk.turns.set('p2'), { type: 'turn:set', payload: { playerId: 'p2' } }],
  ])('%s envoie son événement', async (_, call, expected) => {
    call();
    expect(await fake.next()).toEqual(expected);
  });
});

describe('entrées par état', () => {
  async function hold(playerId: string) {
    fake.send({ type: 'player:input', payload: { playerId, c: 'jump', k: 'down', t: 1 } });
    await vi.waitFor(() => {
      sdk.input.update();
      expect(sdk.input.get(playerId).button('jump').held).toBe(true);
    });
  }

  function held(playerId: string): boolean {
    sdk.input.update();
    return sdk.input.get(playerId).button('jump').held;
  }

  it('player-disconnected remet l’état à zéro et marque le joueur', async () => {
    const onDisconnected = vi.fn();
    sdk.on('player-disconnected', onDisconnected);
    await hold('p2');
    fake.send({ type: 'player:disconnected', payload: { playerId: 'p2' } });
    fake.send({ type: 'player:disconnected', payload: { playerId: 'inconnu' } });
    await vi.waitFor(() =>
      expect(onDisconnected).toHaveBeenCalledWith({ ...max, status: 'disconnected' }),
    );
    expect(onDisconnected).toHaveBeenCalledOnce();
    expect(held('p2')).toBe(false);
    expect(sdk.players.list()[1]?.status).toBe('disconnected');
  });

  it('remet l’état à zéro au départ du joueur', async () => {
    await hold('p2');
    fake.send({ type: 'player:left', payload: { playerId: 'p2', reason: 'left' } });
    await vi.waitFor(() => expect(held('p2')).toBe(false));
  });

  it('remet l’état à zéro au retour du joueur', async () => {
    await hold('p2');
    fake.send({ id: 0, type: 'player:resume', payload: { player: max } });
    await fake.next();
    expect(held('p2')).toBe(false);
  });

  it('remet l’état à zéro pendant la pause', async () => {
    await hold('p1');
    fake.send({ type: 'match:paused', payload: {} });
    fake.send({ type: 'player:input', payload: { playerId: 'p1', c: 'jump', k: 'down', t: 2 } });
    fake.send({ type: 'match:resumed', payload: {} });
    await vi.waitFor(() => expect(held('p1')).toBe(false));
    await hold('p1');
  });

  it('remet l’état à zéro au changement de manette', async () => {
    await hold('p1');
    await hold('p2');
    const some = sdk.controllers.set(layout, { to: ['p2'] });
    fake.send({ re: ((await fake.next()) as { id: number }).id, ok: true, data: {} });
    await some;
    expect(held('p2')).toBe(false);
    expect(held('p1')).toBe(true);
    const all = sdk.controllers.set(layout);
    fake.send({ re: ((await fake.next()) as { id: number }).id, ok: true, data: {} });
    await all;
    expect(held('p1')).toBe(false);
  });
});
