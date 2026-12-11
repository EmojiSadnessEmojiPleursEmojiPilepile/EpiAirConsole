import {
  GAME_PROTOCOL_VERSIONS,
  consoleRequestResponses,
  isSupportedGameProtocol,
  parseGameMessage,
  sdkHelloSchema,
  type Ack,
  type ClientMessageType,
  type ErrorCode,
  type GameState,
  type PortMessage,
  type PublicPlayer,
  type ServerMessage,
} from '@capslock/protocol';
import type { Traffic } from '../devtools/message-log';

export type ServerLink = (type: ClientMessageType, payload: unknown) => Promise<Ack<unknown>>;

export type GameBridgeHooks = {
  send: ServerLink;
  state: () => GameState;
  onConnected: () => void;
  onPong: () => void;
  onReady: () => void;
  onLog: (entry: { level: 'info' | 'warn' | 'error'; message: string }) => void;
  // Version refusée, plantage annoncé par le jeu ou inondation du canal.
  onFailure: (reason: string) => void;
  // Journal du mode développeur : chaque message du port jeu ↔ console.
  onTraffic?: (traffic: Traffic) => void;
};

type Frame = { readonly contentWindow: Pick<Window, 'postMessage'> | null };

// Tableau 7.3 de CONTROLLERS_AND_SDK.md : message du jeu → message du serveur.
const GAME_TO_SERVER: Readonly<Record<string, ClientMessageType>> = {
  'controller:set': 'game:set-controller',
  'controller:state': 'game:component-state',
  'player:private': 'game:private',
  'player:haptics': 'game:haptics',
  'turn:set': 'game:turn',
  'match:pause': 'game:pause',
  'match:resume': 'game:resume',
  'match:end': 'game:end',
  'achievement:unlock': 'game:achievement',
};

export const CONSOLE_REQUEST_TIMEOUT_MS = 2000;
export const GAME_MESSAGES_PER_SECOND = 100;
export const FLOOD_STOP_SECONDS = 6;
export const INCOMPATIBLE_REASON = 'Version du protocole jeu ↔ console refusée.';
export const FLOOD_REASON = 'Le jeu inonde le canal de messages.';
const ABOUT_MAX_LENGTH = 64;

type ConsoleRequestType = keyof typeof consoleRequestResponses;
type Pending = { type: string; resolve: (ack: Ack<unknown>) => void };

export class GameBridge {
  readonly #frame: Frame;
  readonly #host: EventTarget;
  readonly #hooks: GameBridgeHooks;
  readonly #pending = new Map<number, Pending>();
  #port: MessagePort | null = null;
  #nextId = 0;
  #paused = false;
  #second = -1;
  #count = 0;
  #floodStart: number | null = null;

  constructor(frame: Frame, host: EventTarget, hooks: GameBridgeHooks) {
    this.#frame = frame;
    this.#host = host;
    this.#hooks = hooks;
  }

  start(): void {
    this.#host.addEventListener('message', this.#onWindowMessage);
  }

  stop(): void {
    this.#host.removeEventListener('message', this.#onWindowMessage);
    this.#port?.close();
    this.#port = null;
    for (const { resolve } of this.#pending.values()) {
      resolve({ ok: false, error: { code: 'invalid-state', message: 'Le jeu est arrêté.' } });
    }
    this.#pending.clear();
  }

  get connected(): boolean {
    return this.#port !== null;
  }

  ping(): void {
    this.#emit('sdk:ping', {});
  }

  // Tableau 7.4 de CONTROLLERS_AND_SDK.md : message du serveur → message pour le jeu.
  async fromServer(message: ServerMessage): Promise<void> {
    switch (message.type) {
      case 'game:input':
        return this.#emit('player:input', message.payload);
      case 'room:player-disconnected':
        return this.#emit('player:disconnected', message.payload);
      case 'room:player-left':
        return this.#emit('player:left', message.payload);
      case 'room:host-changed':
        return this.#emit('room:host-changed', message.payload);
      case 'room:accessibility':
        return this.#emit('accessibility:changed', message.payload);
      case 'room:state':
        if (message.payload.paused !== this.#paused) {
          this.#paused = message.payload.paused;
          this.#emit(this.#paused ? 'match:paused' : 'match:resumed', {});
        }
        return;
      case 'room:player-joined':
        return this.#welcomePlayer('player:join', message.payload.player);
      case 'room:player-resumed': {
        const player = this.#hooks
          .state()
          .players.find(({ playerId }) => playerId === message.payload.playerId);
        // Le serveur annonce la reprise avant d'envoyer l'état du salon : le joueur y est encore déconnecté.
        if (player) await this.#welcomePlayer('player:resume', { ...player, status: 'connected' });
        return;
      }
    }
  }

  async #welcomePlayer(type: ConsoleRequestType, player: PublicPlayer): Promise<void> {
    const ack = await this.request(type, { player });
    if (!ack.ok) return;
    const answer = consoleRequestResponses[type].safeParse(ack.data);
    if (!answer.success) return;
    const accepted = !('accept' in answer.data) || answer.data.accept;
    if (accepted && answer.data.layout) {
      await this.#hooks.send('game:set-controller', {
        target: [player.playerId],
        layout: answer.data.layout,
      });
    }
  }

  request(
    type: ConsoleRequestType,
    payload: unknown,
    timeoutMs = CONSOLE_REQUEST_TIMEOUT_MS,
  ): Promise<Ack<unknown>> {
    const port = this.#port;
    if (!port) {
      const error = { code: 'invalid-state' as const, message: "Le jeu n'est pas connecté." };
      return Promise.resolve({ ok: false, error });
    }
    const id = this.#nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        resolve({
          ok: false,
          error: { code: 'timeout', message: `Le jeu n'a pas répondu à ${type}.` },
        });
      }, timeoutMs);
      this.#pending.set(id, {
        type,
        resolve: (ack) => {
          clearTimeout(timer);
          resolve(ack);
        },
      });
      this.#trace('out', type, payload);
      port.postMessage({ id, type, payload });
    });
  }

  #onWindowMessage = (event: Event): void => {
    const { source, data } = event as MessageEvent;
    const game = this.#frame.contentWindow;
    // Une autre fenêtre (onglet, autre iframe) ne peut pas ouvrir le canal.
    if (!game || source !== game) return;
    const hello = sdkHelloSchema.safeParse(data);
    if (!hello.success) return;

    if (!isSupportedGameProtocol(hello.data.payload.protocol)) {
      const payload = { supported: [...GAME_PROTOCOL_VERSIONS] };
      this.#trace('in', 'sdk:hello', hello.data.payload);
      this.#trace('out', 'sdk:incompatible', payload);
      game.postMessage({ type: 'sdk:incompatible', payload }, '*');
      this.#hooks.onFailure(INCOMPATIBLE_REASON);
      return;
    }

    this.#port?.close();
    const channel = new MessageChannel();
    this.#port = channel.port1;
    this.#port.onmessage = (message: MessageEvent) => void this.#onGameMessage(message.data);
    const welcome = { protocol: hello.data.payload.protocol, state: this.#hooks.state() };
    this.#trace('in', 'sdk:hello', hello.data.payload);
    this.#trace('out', 'sdk:welcome', welcome);
    // Le jeu n'a pas d'origine (iframe sans allow-same-origin) : seule la cible '*' l'atteint.
    game.postMessage({ type: 'sdk:welcome', payload: welcome }, '*', [channel.port2]);
    this.#hooks.onConnected();
  };

  async #onGameMessage(raw: unknown): Promise<void> {
    if (!this.#withinRate()) return;
    const parsed = parseGameMessage(raw);
    if (!parsed.ok) {
      this.#trace('in', 'invalide', raw);
      this.#refuse(raw, parsed.error.code, parsed.error.message);
      return;
    }
    const message = parsed.message;
    if (message.form === 'response') return this.#settle(message);
    this.#trace('in', message.type, message.payload);

    if (message.type === 'sdk:pong') {
      this.#hooks.onPong();
      return;
    }
    if (message.type === 'match:crashed') {
      this.#hooks.onFailure((message.payload as { reason: string }).reason);
      return;
    }
    if (message.type === 'sdk:log') {
      this.#hooks.onLog(message.payload as Parameters<GameBridgeHooks['onLog']>[0]);
      return;
    }
    if (message.type === 'match:ready') {
      this.#hooks.onReady();
      return;
    }

    const serverType = GAME_TO_SERVER[message.type];
    if (!serverType) return;
    const ack = await this.#hooks.send(serverType, message.payload);
    if (message.form === 'request') {
      this.#trace('out', message.type, ack, true);
      this.#port?.postMessage({ re: message.id, ...ack });
    } else if (!ack.ok) {
      this.#emit('sdk:error', { ...ack.error, about: message.type });
    }
  }

  // Après FLOOD_STOP_SECONDS secondes de suite au-dessus de la limite, le jeu est arrêté.
  #withinRate(): boolean {
    const second = Math.floor(Date.now() / 1000);
    if (second !== this.#second) {
      const floodGoesOn = second === this.#second + 1 && this.#count > GAME_MESSAGES_PER_SECOND;
      if (!floodGoesOn) this.#floodStart = null;
      this.#second = second;
      this.#count = 0;
    }
    this.#count++;
    if (this.#count <= GAME_MESSAGES_PER_SECOND) return true;

    this.#floodStart ??= second;
    if (second - this.#floodStart + 1 >= FLOOD_STOP_SECONDS) {
      if (this.#count === GAME_MESSAGES_PER_SECOND + 1) this.#hooks.onFailure(FLOOD_REASON);
    } else if (this.#count === GAME_MESSAGES_PER_SECOND + 1) {
      this.#emit('sdk:error', {
        code: 'rate-limited',
        about: '',
        message: `Plus de ${GAME_MESSAGES_PER_SECOND} messages par seconde : les suivants sont ignorés.`,
      });
    }
    return false;
  }

  #settle(response: Extract<PortMessage, { form: 'response' }>): void {
    const ack: Ack<unknown> = response.ok
      ? { ok: true, data: response.data }
      : { ok: false, error: response.error };
    const pending = this.#pending.get(response.re);
    this.#trace('in', pending?.type ?? `réponse ${response.re}`, ack, true);
    if (!pending) return;
    this.#pending.delete(response.re);
    pending.resolve(ack);
  }

  #refuse(raw: unknown, code: ErrorCode, message: string): void {
    const fields = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    const about = typeof fields.type === 'string' ? fields.type.slice(0, ABOUT_MAX_LENGTH) : '';
    this.#emit('sdk:error', { code, about, message: message.slice(0, 500) });
    // Une requête refusée reçoit aussi sa réponse : la promesse du jeu n'attend pas 5 s.
    if (Number.isInteger(fields.id) && (fields.id as number) >= 0 && !('re' in fields)) {
      this.#trace('out', about || 'invalide', { ok: false, error: { code, message } }, true);
      this.#port?.postMessage({ re: fields.id, ok: false, error: { code, message } });
    }
  }

  #emit(type: string, payload: unknown): void {
    if (!this.#port) return;
    this.#trace('out', type, payload);
    this.#port.postMessage({ type, payload });
  }

  #trace(direction: Traffic['direction'], type: string, payload: unknown, reply = false): void {
    this.#hooks.onTraffic?.({ direction, type, payload, reply });
  }
}
