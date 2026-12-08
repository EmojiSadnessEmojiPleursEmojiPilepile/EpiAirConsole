import type { ServerMessage } from '@capslock/protocol';
import { GameBridge, type GameBridgeHooks } from './game-bridge';

export const HEARTBEAT_INTERVAL_MS = 2000;
export const HEARTBEAT_TIMEOUT_MS = 6000;
export const READY_TIMEOUT_MS = 30_000;
export const HEARTBEAT_REASON = 'Le jeu ne répond plus.';
export const READY_REASON = "Le jeu n'a pas fini de charger à temps.";

// Le serveur ne connaît que `in-game` : la console y distingue trois phases.
export type GamePhase = 'loading' | 'playing' | 'paused' | 'stopped';

export type GameSessionHooks = Pick<GameBridgeHooks, 'send' | 'state' | 'onLog' | 'onTraffic'> & {
  onPhase: (phase: GamePhase) => void;
  onStopped: (reason: string) => void;
};

type Frame = ConstructorParameters<typeof GameBridge>[0];

export class GameSession {
  readonly #bridge: GameBridge;
  readonly #hooks: GameSessionHooks;
  #phase: GamePhase = 'loading';
  #waitingJoins: ServerMessage[] = [];
  #readyTimer: ReturnType<typeof setTimeout> | undefined;
  #heartbeat: ReturnType<typeof setInterval> | undefined;
  #lastPong = 0;

  constructor(frame: Frame, host: EventTarget, hooks: GameSessionHooks) {
    this.#hooks = hooks;
    this.#bridge = new GameBridge(frame, host, {
      send: hooks.send,
      state: hooks.state,
      onLog: hooks.onLog,
      onTraffic: hooks.onTraffic,
      onConnected: () => this.#startHeartbeat(),
      onPong: () => {
        this.#lastPong = Date.now();
      },
      onReady: () => this.#onReady(),
      onFailure: (reason) => this.abort(reason),
    });
  }

  get phase(): GamePhase {
    return this.#phase;
  }

  start(): void {
    this.#bridge.start();
    this.#readyTimer = setTimeout(() => this.abort(READY_REASON), READY_TIMEOUT_MS);
  }

  fromServer(message: ServerMessage): void {
    if (this.#phase === 'stopped') return;
    if (message.type === 'room:state' && this.#phase !== 'loading') {
      this.#setPhase(message.payload.paused ? 'paused' : 'playing');
    }
    // Un jeu qui charge encore ne peut pas répondre : ses arrivées attendent match:ready.
    if (this.#phase === 'loading' && message.type === 'room:player-joined') {
      this.#waitingJoins.push(message);
      return;
    }
    void this.#bridge.fromServer(message);
  }

  // Retour au salon : le serveur garde les joueurs connectés.
  abort(reason: string): void {
    if (this.#phase === 'stopped') return;
    this.dispose();
    void this.#hooks.send('game:crashed', { reason });
    this.#hooks.onStopped(reason);
  }

  dispose(): void {
    clearTimeout(this.#readyTimer);
    clearInterval(this.#heartbeat);
    this.#waitingJoins = [];
    this.#bridge.stop();
    this.#setPhase('stopped');
  }

  #onReady(): void {
    if (this.#phase !== 'loading') return;
    clearTimeout(this.#readyTimer);
    this.#setPhase('playing');
    for (const message of this.#waitingJoins.splice(0)) void this.#bridge.fromServer(message);
  }

  #startHeartbeat(): void {
    this.#lastPong = Date.now();
    clearInterval(this.#heartbeat);
    this.#heartbeat = setInterval(() => {
      if (Date.now() - this.#lastPong >= HEARTBEAT_TIMEOUT_MS) this.abort(HEARTBEAT_REASON);
      else this.#bridge.ping();
    }, HEARTBEAT_INTERVAL_MS);
  }

  #setPhase(phase: GamePhase): void {
    if (phase === this.#phase) return;
    this.#phase = phase;
    this.#hooks.onPhase(phase);
  }
}
