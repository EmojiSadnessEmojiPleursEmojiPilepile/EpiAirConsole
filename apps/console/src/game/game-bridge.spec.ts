import type { Ack, GameState, ServerMessage } from '@capslock/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CONSOLE_REQUEST_TIMEOUT_MS,
  FLOOD_REASON,
  FLOOD_STOP_SECONDS,
  GAME_MESSAGES_PER_SECOND,
  GameBridge,
  INCOMPATIBLE_REASON,
  type GameBridgeHooks,
} from './game-bridge';
import { DEFAULT_ACCESSIBILITY } from './game-state';

const player = {
  playerId: 'p1',
  nickname: 'Zoé',
  avatar: { type: 'preset', id: 'robot-01' },
  color: 0,

  shape: 0,
  status: 'connected',
  simulated: false,
} as const;

const state: GameState = {
  players: [{ ...player }],
  hostPlayerId: 'p1',
  locale: 'fr',
  accessibility: { room: DEFAULT_ACCESSIBILITY, players: { p1: DEFAULT_ACCESSIBILITY } },
  assetsUrl: '/assets/bank/',
};

const layout = {
  id: 'main',
  portrait: { columns: 1, rows: 1, positions: { jump: { x: 0, y: 0, w: 1, h: 1 } } },
  components: [{ id: 'jump', kind: 'button', label: { fr: 'Sauter', en: 'Jump' } }],
};

const hello = { type: 'sdk:hello', payload: { protocol: 1, sdkVersion: '0.1.0' } };

function server(type: ServerMessage['type'], payload: unknown): ServerMessage {
  return { v: 1, type, payload } as ServerMessage;
}

type Setup = {
  bridge: GameBridge;
  hooks: GameBridgeHooks & {
    send: ReturnType<typeof vi.fn>;
    onTraffic: ReturnType<typeof vi.fn>;
  };
  game: { postMessage: ReturnType<typeof vi.fn> };
  host: EventTarget;
  received: unknown[];
  port: MessagePort;
  next: () => Promise<unknown>;
};

const ports: MessagePort[] = [];

afterEach(() => {
  for (const port of ports.splice(0)) port.close();
});

function setup(answer: Ack<unknown> = { ok: true, data: {} }): Omit<Setup, 'port' | 'next'> {
  const game = { postMessage: vi.fn() };
  const host = new EventTarget();
  const hooks = {
    send: vi.fn(async () => answer),
    state: () => state,
    onConnected: vi.fn(),
    onPong: vi.fn(),
    onReady: vi.fn(),
    onLog: vi.fn(),
    onFailure: vi.fn(),
    onTraffic: vi.fn(),
  };
  const bridge = new GameBridge({ contentWindow: game as unknown as Window }, host, hooks);
  bridge.start();
  return { bridge, hooks, game, host, received: [] };
}

function say(host: EventTarget, data: unknown, source: unknown): void {
  host.dispatchEvent(Object.assign(new Event('message'), { data, source }));
}

async function connected(answer?: Ack<unknown>): Promise<Setup> {
  const base = setup(answer);
  say(base.host, hello, base.game);
  const port = base.game.postMessage.mock.calls[0]?.[2]?.[0] as MessagePort;
  ports.push(port);
  port.onmessage = (event: MessageEvent) => base.received.push(event.data);
  const next = async () => {
    const count = base.received.length;
    await vi.waitFor(() => {
      if (base.received.length <= count) throw new Error('Aucun message.');
    });
    return base.received.at(-1);
  };
  return { ...base, port, next };
}

describe('poignée de main', () => {
  it('envoie sdk:welcome avec l’état complet et un port', async () => {
    const { game, bridge } = await connected();
    expect(game.postMessage).toHaveBeenCalledWith(
      { type: 'sdk:welcome', payload: { protocol: 1, state } },
      '*',
      [expect.any(MessagePort)],
    );
    expect(bridge.connected).toBe(true);
  });

  it('ignore un sdk:hello qui ne vient pas de son iframe', () => {
    const { host, game, bridge } = setup();
    say(host, hello, {});
    say(host, hello, null);
    expect(game.postMessage).not.toHaveBeenCalled();
    expect(bridge.connected).toBe(false);
  });

  it('ignore un message qui n’est pas un sdk:hello', () => {
    const { host, game } = setup();
    say(host, { type: 'sdk:hello', payload: { protocol: 1 } }, game);
    expect(game.postMessage).not.toHaveBeenCalled();
  });

  it('refuse une version inconnue et revient au salon', () => {
    const { host, game, hooks, bridge } = setup();
    say(host, { type: 'sdk:hello', payload: { protocol: 9, sdkVersion: '9.0.0' } }, game);
    expect(game.postMessage).toHaveBeenCalledWith(
      { type: 'sdk:incompatible', payload: { supported: [1] } },
      '*',
    );
    expect(hooks.onFailure).toHaveBeenCalledWith(INCOMPATIBLE_REASON);
    expect(hooks.onConnected).not.toHaveBeenCalled();
    expect(bridge.connected).toBe(false);
  });

  it('ne fait rien sans iframe chargée', () => {
    const host = new EventTarget();
    const send = vi.fn();
    const bridge = new GameBridge({ contentWindow: null }, host, {
      send,
      state: () => state,
      onConnected: vi.fn(),
      onPong: vi.fn(),
      onReady: vi.fn(),
      onLog: vi.fn(),
      onFailure: vi.fn(),
    });
    bridge.start();
    say(host, hello, null);
    expect(bridge.connected).toBe(false);
  });
});

describe('messages du jeu', () => {
  it('renvoie sdk:error pour un message invalide', async () => {
    const { port, next, hooks } = await connected();
    port.postMessage({ type: 'player:haptics', payload: { playerId: 'p1', pattern: [] } });
    expect(await next()).toEqual({
      type: 'sdk:error',
      payload: { code: 'invalid-payload', about: 'player:haptics', message: expect.any(String) },
    });
    port.postMessage(42);
    expect(await next()).toMatchObject({
      type: 'sdk:error',
      payload: { code: 'invalid-message', about: '' },
    });
    expect(hooks.send).not.toHaveBeenCalled();
  });

  it('répond aussi à une requête invalide', async () => {
    const { port, next, received } = await connected();
    port.postMessage({ id: 4, type: 'controller:set', payload: { target: 'all' } });
    await next();
    await vi.waitFor(() => expect(received).toHaveLength(2));
    expect(received[1]).toEqual({
      re: 4,
      ok: false,
      error: { code: 'invalid-payload', message: expect.any(String) },
    });
  });

  it('refuse player:input envoyé par le jeu', async () => {
    const { port, next, hooks } = await connected();
    port.postMessage({
      type: 'player:input',
      payload: { playerId: 'p1', c: 'jump', k: 'down', t: 1 },
    });
    expect(await next()).toMatchObject({
      type: 'sdk:error',
      payload: { code: 'unknown-type', about: 'player:input' },
    });
    expect(hooks.send).not.toHaveBeenCalled();
  });

  it.each([
    ['controller:set', 'game:set-controller', { target: 'all', layout }],
    ['match:end', 'game:end', { results: [{ playerId: 'p1', score: 3, rank: 1 }] }],
    ['achievement:unlock', 'game:achievement', { playerId: 'p1', achievementId: 'first-blood' }],
  ])('relaie la requête %s vers %s et renvoie la réponse', async (type, serverType, payload) => {
    const { port, next, hooks } = await connected();
    port.postMessage({ id: 0, type, payload });
    expect(await next()).toEqual({ re: 0, ok: true, data: {} });
    expect(hooks.send).toHaveBeenCalledWith(serverType, payload);
  });

  it('renvoie le refus du serveur dans la réponse', async () => {
    const error = { code: 'forbidden' as const, message: 'Non.' };
    const { port, next } = await connected({ ok: false, error });
    port.postMessage({ id: 2, type: 'match:end', payload: { results: [] } });
    expect(await next()).toEqual({ re: 2, ok: false, error });
  });

  it.each([
    ['player:private', 'game:private', { playerId: 'p1', component: 'hand', value: [] }],
    ['player:haptics', 'game:haptics', { playerId: 'p1', pattern: [100] }],
    ['turn:set', 'game:turn', { playerId: 'p1' }],
    ['match:pause', 'game:pause', {}],
    ['match:resume', 'game:resume', {}],
  ])('relaie l’événement %s vers %s', async (type, serverType, payload) => {
    const { port, hooks } = await connected();
    port.postMessage({ type, payload });
    await vi.waitFor(() => expect(hooks.send).toHaveBeenCalledWith(serverType, payload));
  });

  it('signale un événement refusé par le serveur', async () => {
    const error = { code: 'invalid-payload' as const, message: 'Composant absent.' };
    const { port, next } = await connected({ ok: false, error });
    port.postMessage({
      type: 'player:private',
      payload: { playerId: 'p1', component: 'hand', value: 'x' },
    });
    expect(await next()).toEqual({
      type: 'sdk:error',
      payload: { ...error, about: 'player:private' },
    });
  });

  it('traite sdk:log, match:ready et sdk:pong dans la console', async () => {
    const { port, hooks } = await connected();
    port.postMessage({ type: 'sdk:pong', payload: {} });
    port.postMessage({ type: 'sdk:log', payload: { level: 'error', message: 'oups' } });
    port.postMessage({ type: 'match:ready', payload: {} });
    await vi.waitFor(() => expect(hooks.onReady).toHaveBeenCalledOnce());
    expect(hooks.onPong).toHaveBeenCalledOnce();
    expect(hooks.onLog).toHaveBeenCalledWith({ level: 'error', message: 'oups' });
    expect(hooks.onFailure).not.toHaveBeenCalled();
    expect(hooks.send).not.toHaveBeenCalled();
  });

  it('signale match:crashed sans le relayer', async () => {
    const { port, hooks } = await connected();
    port.postMessage({ type: 'match:crashed', payload: { reason: 'boum' } });
    await vi.waitFor(() => expect(hooks.onFailure).toHaveBeenCalledWith('boum'));
    expect(hooks.send).not.toHaveBeenCalled();
  });

  it('envoie sdk:ping', async () => {
    const { bridge, next, hooks } = await connected();
    expect(hooks.onConnected).toHaveBeenCalledOnce();
    bridge.ping();
    expect(await next()).toEqual({ type: 'sdk:ping', payload: {} });
  });
});

describe('limite de débit', () => {
  afterEach(() => vi.useRealTimers());

  async function flood(port: MessagePort, count: number) {
    for (let i = 0; i < count; i++) port.postMessage({ type: 'sdk:pong', payload: {} });
  }

  it('ignore les messages en trop et le signale une fois par seconde', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 0 });
    const { port, hooks, received } = await connected();
    await flood(port, GAME_MESSAGES_PER_SECOND + 20);
    await vi.waitFor(() => expect(received).toHaveLength(1));
    expect(received[0]).toMatchObject({ type: 'sdk:error', payload: { code: 'rate-limited' } });
    expect(hooks.onPong).toHaveBeenCalledTimes(GAME_MESSAGES_PER_SECOND);
    expect(hooks.onFailure).not.toHaveBeenCalled();
  });

  it(`arrête un jeu qui inonde le canal pendant ${FLOOD_STOP_SECONDS} s`, async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 0 });
    const { port, hooks, received } = await connected();
    for (let second = 0; second < FLOOD_STOP_SECONDS; second++) {
      vi.setSystemTime(second * 1000);
      await flood(port, GAME_MESSAGES_PER_SECOND + 1);
      await vi.waitFor(() =>
        expect(hooks.onPong).toHaveBeenCalledTimes((second + 1) * GAME_MESSAGES_PER_SECOND),
      );
      await vi.waitFor(() =>
        expect(received.length + vi.mocked(hooks.onFailure).mock.calls.length).toBe(second + 1),
      );
    }
    expect(hooks.onFailure).toHaveBeenCalledExactlyOnceWith(FLOOD_REASON);
    expect(received).toHaveLength(FLOOD_STOP_SECONDS - 1);
  });

  it('remet le compte à zéro après une seconde calme', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 0 });
    const { port, hooks } = await connected();
    const seconds = [0, 1, 2, 3, 4, 6, 7];
    for (const [index, second] of seconds.entries()) {
      vi.setSystemTime(second * 1000);
      await flood(port, GAME_MESSAGES_PER_SECOND + 1);
      await vi.waitFor(() =>
        expect(hooks.onPong).toHaveBeenCalledTimes((index + 1) * GAME_MESSAGES_PER_SECOND),
      );
    }
    expect(hooks.onFailure).not.toHaveBeenCalled();
  });
});

describe('requêtes de la console', () => {
  afterEach(() => vi.useRealTimers());

  it(`rend une erreur timeout sans réponse du jeu après ${CONSOLE_REQUEST_TIMEOUT_MS} ms`, async () => {
    const { bridge, next } = await connected();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const pending = bridge.request('player:join', { player });
    await next();
    vi.advanceTimersByTime(CONSOLE_REQUEST_TIMEOUT_MS);
    await expect(pending).resolves.toMatchObject({ ok: false, error: { code: 'timeout' } });
  });
});

describe('messages du serveur', () => {
  it.each([
    [
      'game:input',
      { playerId: 'p1', c: 'jump', k: 'down', t: 5 },
      'player:input',
      { playerId: 'p1', c: 'jump', k: 'down', t: 5 },
    ],
    ['room:player-disconnected', { playerId: 'p1' }, 'player:disconnected', { playerId: 'p1' }],
    [
      'room:player-left',
      { playerId: 'p1', reason: 'left' },
      'player:left',
      { playerId: 'p1', reason: 'left' },
    ],
    ['room:host-changed', { hostPlayerId: 'p1' }, 'room:host-changed', { hostPlayerId: 'p1' }],
    [
      'room:accessibility',
      { playerId: 'p1', options: DEFAULT_ACCESSIBILITY },
      'accessibility:changed',
      { playerId: 'p1', options: DEFAULT_ACCESSIBILITY },
    ],
  ] as const)('relaie %s vers le jeu', async (type, payload, gameType, gamePayload) => {
    const { bridge, next } = await connected();
    void bridge.fromServer(server(type, payload));
    expect(await next()).toEqual({ type: gameType, payload: gamePayload });
  });

  it('annonce la pause et la reprise une seule fois', async () => {
    const { bridge, next, received } = await connected();
    const roomState = (paused: boolean) =>
      server('room:state', {
        players: [player],
        hostPlayerId: 'p1',
        state: 'in-game',
        currentGameId: 'demo',
        paused,
      });
    await bridge.fromServer(roomState(false));
    await bridge.fromServer(roomState(true));
    expect(await next()).toEqual({ type: 'match:paused', payload: {} });
    await bridge.fromServer(roomState(true));
    await bridge.fromServer(roomState(false));
    expect(await next()).toEqual({ type: 'match:resumed', payload: {} });
    expect(received).toHaveLength(2);
  });

  it('demande au jeu d’accepter un joueur et envoie sa manette', async () => {
    const { bridge, next, port, hooks } = await connected();
    const joining = bridge.fromServer(server('room:player-joined', { player }));
    expect(await next()).toEqual({ id: 0, type: 'player:join', payload: { player } });
    port.postMessage({ re: 0, ok: true, data: { accept: true, layout } });
    await joining;
    expect(hooks.send).toHaveBeenCalledWith('game:set-controller', { target: ['p1'], layout });
  });

  it('n’envoie pas de manette à un joueur refusé', async () => {
    const { bridge, next, port, hooks } = await connected();
    const joining = bridge.fromServer(server('room:player-joined', { player }));
    await next();
    port.postMessage({ re: 0, ok: true, data: { accept: false, layout } });
    await joining;
    expect(hooks.send).not.toHaveBeenCalled();
  });

  it('demande au jeu la manette d’un joueur qui revient', async () => {
    const { bridge, next, port, hooks } = await connected();
    const resuming = bridge.fromServer(server('room:player-resumed', { playerId: 'p1' }));
    expect(await next()).toEqual({ id: 0, type: 'player:resume', payload: { player } });
    port.postMessage({ re: 0, ok: true, data: { layout } });
    await resuming;
    expect(hooks.send).toHaveBeenCalledWith('game:set-controller', { target: ['p1'], layout });
  });

  // Le serveur annonce la reprise avant d'envoyer l'état du salon à jour.
  it('annonce au jeu un joueur connecté, même avant le nouvel état du salon', async () => {
    const { bridge, next, hooks } = await connected();
    vi.spyOn(hooks, 'state').mockReturnValue({
      ...state,
      players: [{ ...player, status: 'disconnected' }],
    });
    void bridge.fromServer(server('room:player-resumed', { playerId: 'p1' }));
    expect(await next()).toEqual({
      id: 0,
      type: 'player:resume',
      payload: { player: { ...player, status: 'connected' } },
    });
  });

  it('ignore une réponse invalide, refusée ou inconnue du jeu', async () => {
    const { bridge, next, port, hooks } = await connected();
    const first = bridge.fromServer(server('room:player-joined', { player }));
    await next();
    port.postMessage({ re: 9, ok: true, data: {} });
    port.postMessage({ re: 0, ok: true, data: { accept: 'oui' } });
    await first;
    const second = bridge.fromServer(server('room:player-resumed', { playerId: 'p1' }));
    await next();
    port.postMessage({ re: 1, ok: false, error: { code: 'internal', message: 'boum' } });
    await second;
    await bridge.fromServer(server('room:player-resumed', { playerId: 'inconnu' }));
    expect(hooks.send).not.toHaveBeenCalled();
  });

  it('arrête le canal et libère les requêtes en attente', async () => {
    const { bridge, next } = await connected();
    const pending = bridge.request('player:join', { player });
    await next();
    bridge.stop();
    await expect(pending).resolves.toMatchObject({ ok: false, error: { code: 'invalid-state' } });
    expect(bridge.connected).toBe(false);
    await expect(bridge.request('player:join', { player })).resolves.toMatchObject({ ok: false });
  });
});

describe('journal du port jeu ↔ console', () => {
  const traffic = (hooks: Setup['hooks']) => hooks.onTraffic.mock.calls.map(([item]) => item);

  it('note la poignée de main', async () => {
    const { hooks } = await connected();
    expect(traffic(hooks)).toEqual([
      { direction: 'in', type: 'sdk:hello', payload: hello.payload, reply: false },
      { direction: 'out', type: 'sdk:welcome', payload: { protocol: 1, state }, reply: false },
    ]);
  });

  it('note une requête du jeu et sa réponse', async () => {
    const { port, next, hooks } = await connected();
    hooks.onTraffic.mockClear();
    const payload = { target: 'all', layout };
    port.postMessage({ id: 0, type: 'controller:set', payload });
    await next();
    expect(traffic(hooks)).toEqual([
      { direction: 'in', type: 'controller:set', payload, reply: false },
      { direction: 'out', type: 'controller:set', payload: { ok: true, data: {} }, reply: true },
    ]);
  });

  it('note un message du serveur transmis au jeu', async () => {
    const { bridge, next, hooks } = await connected();
    const input = { playerId: 'p1', c: 'jump', k: 'down', t: 1 };
    void bridge.fromServer(server('game:input', input));
    await next();
    expect(traffic(hooks).at(-1)).toEqual({
      direction: 'out',
      type: 'player:input',
      payload: input,
      reply: false,
    });
  });

  it('note une requête de la console avec le type de sa réponse', async () => {
    const { bridge, port, next, hooks } = await connected();
    const pending = bridge.request('player:join', { player });
    await next();
    port.postMessage({ re: 0, ok: true, data: { accept: true } });
    await pending;
    expect(traffic(hooks).slice(-2)).toEqual([
      { direction: 'out', type: 'player:join', payload: { player }, reply: false },
      {
        direction: 'in',
        type: 'player:join',
        payload: { ok: true, data: { accept: true } },
        reply: true,
      },
    ]);
  });

  it('note un message invalide du jeu', async () => {
    const { port, next, hooks } = await connected();
    port.postMessage(42);
    await next();
    expect(traffic(hooks)).toContainEqual({
      direction: 'in',
      type: 'invalide',
      payload: 42,
      reply: false,
    });
  });
});
