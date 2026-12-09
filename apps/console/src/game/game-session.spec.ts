import type { GameState, ServerMessage } from '@capslock/protocol';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { CONSOLE_REQUEST_TIMEOUT_MS } from './game-bridge';
import {
  GameSession,
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_REASON,
  HEARTBEAT_TIMEOUT_MS,
  READY_REASON,
  READY_TIMEOUT_MS,
  type GameSessionHooks,
} from './game-session';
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

function server(type: ServerMessage['type'], payload: unknown): ServerMessage {
  return { v: 1, type, payload } as ServerMessage;
}

function roomState(paused: boolean): ServerMessage {
  return server('room:state', {
    players: [player],
    hostPlayerId: 'p1',
    state: 'in-game',
    currentGameId: 'demo',
    paused,
  });
}

// Les messages d'un MessagePort passent par la boucle d'événements, pas par les minuteries simulées.
function tick(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

async function until(check: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !check(); i++) await tick();
  if (!check()) throw new Error('Condition jamais remplie.');
}

let session: GameSession;
let hooks: {
  send: Mock<GameSessionHooks['send']>;
  state: () => GameState;
  onLog: Mock<GameSessionHooks['onLog']>;
  onPhase: Mock<GameSessionHooks['onPhase']>;
  onStopped: Mock<GameSessionHooks['onStopped']>;
};
let game: { postMessage: ReturnType<typeof vi.fn> };
let host: EventTarget;
let port: MessagePort;
let received: { type?: string; id?: number }[];

function openChannel(): void {
  host.dispatchEvent(
    Object.assign(new Event('message'), {
      source: game,
      data: { type: 'sdk:hello', payload: { protocol: 1, sdkVersion: '0.1.0' } },
    }),
  );
  port = game.postMessage.mock.calls[0]?.[2]?.[0] as MessagePort;
  port.onmessage = (event: MessageEvent) => received.push(event.data);
}

function count(type: string): number {
  return received.filter((message) => message.type === type).length;
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
  });
  hooks = {
    send: vi.fn<GameSessionHooks['send']>(async () => ({ ok: true, data: {} })),
    state: () => state,
    onLog: vi.fn<GameSessionHooks['onLog']>(),
    onPhase: vi.fn<GameSessionHooks['onPhase']>(),
    onStopped: vi.fn<GameSessionHooks['onStopped']>(),
  };
  game = { postMessage: vi.fn() };
  host = new EventTarget();
  received = [];
  session = new GameSession({ contentWindow: game as unknown as Window }, host, hooks);
  session.start();
});

afterEach(() => {
  session.dispose();
  port?.close();
  vi.useRealTimers();
});

describe('phases', () => {
  it('passe de chargement à partie en cours, puis pause et reprise', async () => {
    expect(session.phase).toBe('loading');
    session.fromServer(roomState(false));
    expect(session.phase).toBe('loading');
    openChannel();
    port.postMessage({ type: 'match:ready', payload: {} });
    await until(() => session.phase === 'playing');
    session.fromServer(roomState(true));
    expect(session.phase).toBe('paused');
    session.fromServer(roomState(false));
    expect(hooks.onPhase.mock.calls.map(([phase]) => phase)).toEqual([
      'playing',
      'paused',
      'playing',
    ]);
  });

  it(`revient au salon sans match:ready après ${READY_TIMEOUT_MS / 1000} s`, () => {
    vi.advanceTimersByTime(READY_TIMEOUT_MS - 1);
    expect(hooks.onStopped).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(hooks.send).toHaveBeenCalledWith('game:crashed', { reason: READY_REASON });
    expect(hooks.onStopped).toHaveBeenCalledWith(READY_REASON);
    expect(session.phase).toBe('stopped');
  });

  it('ne revient pas au salon si le jeu est prêt à temps', async () => {
    openChannel();
    port.postMessage({ type: 'match:ready', payload: {} });
    await until(() => session.phase === 'playing');
    port.postMessage({ type: 'match:ready', payload: {} });
    vi.advanceTimersByTime(READY_TIMEOUT_MS);
    expect(hooks.send).not.toHaveBeenCalledWith('game:crashed', { reason: READY_REASON });
  });
});

describe('battement de cœur', () => {
  it(`envoie sdk:ping toutes les ${HEARTBEAT_INTERVAL_MS / 1000} s et garde un jeu qui répond`, async () => {
    openChannel();
    for (let beat = 1; beat <= 5; beat++) {
      vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS);
      await until(() => count('sdk:ping') === beat);
      port.postMessage({ type: 'sdk:pong', payload: {} });
      await tick();
      await tick();
    }
    expect(hooks.onStopped).not.toHaveBeenCalled();
  });

  it(`arrête le jeu après ${HEARTBEAT_TIMEOUT_MS / 1000} s sans sdk:pong`, async () => {
    openChannel();
    vi.advanceTimersByTime(HEARTBEAT_TIMEOUT_MS - HEARTBEAT_INTERVAL_MS);
    await until(() => count('sdk:ping') === 2);
    expect(hooks.onStopped).not.toHaveBeenCalled();
    vi.advanceTimersByTime(HEARTBEAT_INTERVAL_MS);
    expect(hooks.onStopped).toHaveBeenCalledWith(HEARTBEAT_REASON);
    expect(hooks.send).toHaveBeenCalledWith('game:crashed', { reason: HEARTBEAT_REASON });
  });
});

describe('arrivées et retours de joueurs', () => {
  it('garde les arrivées du chargement jusqu’à match:ready', async () => {
    openChannel();
    session.fromServer(server('room:player-joined', { player }));
    await tick();
    expect(count('player:join')).toBe(0);
    port.postMessage({ type: 'match:ready', payload: {} });
    await until(() => count('player:join') === 1);
    const request = received.find(({ type }) => type === 'player:join');
    port.postMessage({ re: request?.id, ok: true, data: { accept: true, layout } });
    await until(() => hooks.send.mock.calls.length === 1);
    expect(hooks.send).toHaveBeenCalledWith('game:set-controller', { target: ['p1'], layout });
  });

  it.each(['room:player-joined', 'room:player-resumed'] as const)(
    'sans réponse à %s après 2 s, le joueur ne reçoit pas de nouvelle manette',
    async (type) => {
      openChannel();
      port.postMessage({ type: 'match:ready', payload: {} });
      await until(() => session.phase === 'playing');
      session.fromServer(
        server(type, type === 'room:player-joined' ? { player } : { playerId: 'p1' }),
      );
      await until(() => received.some(({ id }) => id === 0));
      vi.advanceTimersByTime(CONSOLE_REQUEST_TIMEOUT_MS);
      port.postMessage({ re: 0, ok: true, data: { accept: true, layout } });
      await tick();
      await tick();
      expect(hooks.send).not.toHaveBeenCalled();
    },
  );
});

describe('arrêt', () => {
  it('match:crashed arrête le jeu, une erreur dans sdk:log ne l’arrête pas', async () => {
    openChannel();
    port.postMessage({ type: 'sdk:log', payload: { level: 'error', message: 'TypeError' } });
    await until(() => hooks.onLog.mock.calls.length === 1);
    expect(hooks.onStopped).not.toHaveBeenCalled();
    port.postMessage({ type: 'match:crashed', payload: { reason: 'boum' } });
    await until(() => hooks.onStopped.mock.calls.length === 1);
    expect(hooks.send).toHaveBeenCalledExactlyOnceWith('game:crashed', { reason: 'boum' });
  });

  it('ne fait rien après l’arrêt', () => {
    openChannel();
    session.abort('fin');
    session.abort('encore');
    session.fromServer(server('room:player-joined', { player }));
    expect(hooks.onStopped).toHaveBeenCalledOnce();
    expect(hooks.send).toHaveBeenCalledOnce();
  });

  it('dispose arrête le jeu sans prévenir le serveur', () => {
    openChannel();
    session.dispose();
    vi.advanceTimersByTime(READY_TIMEOUT_MS);
    expect(hooks.send).not.toHaveBeenCalled();
    expect(session.phase).toBe('stopped');
  });
});
