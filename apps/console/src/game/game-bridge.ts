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

export type ServerLink = (type: ClientMessageType, payload: unknown) => Promise<Ack<unknown>>;

export type GameBridgeHooks = {
  send: ServerLink;
  state: () => GameState;
  onReady: () => void;
  onLog: (entry: { level: 'info' | 'warn' | 'error'; message: string }) => void;
};

type Frame = { readonly contentWindow: Pick<Window, 'postMessage'> | null };

// Tableau 7.3 de CONTROLLERS_AND_SDK.md : message du jeu → message du serveur.
const GAME_TO_SERVER: Readonly<Record<string, ClientMessageType>> = {
  'controller:set': 'game:set-controller',
  'player:private': 'game:private',
  'player:haptics': 'game:haptics',
  'turn:set': 'game:turn',
  'match:pause': 'game:pause',
  'match:resume': 'game:resume',
  'match:end': 'game:end',
  'achievement:unlock': 'game:achievement',
  'match:crashed': 'game:crashed',
};

const INCOMPATIBLE_REASON = 'Version du protocole jeu ↔ console refusée.';
const ABOUT_MAX_LENGTH = 64;

type ConsoleRequestType = keyof typeof consoleRequestResponses;
type Pending = { resolve: (ack: Ack<unknown>) => void };

export class GameBridge {
  readonly #frame: Frame;
  readonly #host: EventTarget;
  readonly #hooks: GameBridgeHooks;
  readonly #pending = new Map<number, Pending>();
  #port: MessagePort | null = null;
  #nextId = 0;
  #paused = false;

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
        if (player) await this.#welcomePlayer('player:resume', player);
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

  request(type: ConsoleRequestType, payload: unknown): Promise<Ack<unknown>> {
    const port = this.#port;
    if (!port) {
      const error = { code: 'invalid-state' as const, message: "Le jeu n'est pas connecté." };
      return Promise.resolve({ ok: false, error });
    }
    const id = this.#nextId++;
    return new Promise((resolve) => {
      this.#pending.set(id, { resolve });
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
      game.postMessage(
        { type: 'sdk:incompatible', payload: { supported: [...GAME_PROTOCOL_VERSIONS] } },
        '*',
      );
      void this.#hooks.send('game:crashed', { reason: INCOMPATIBLE_REASON });
      return;
    }

    this.#port?.close();
    const channel = new MessageChannel();
    this.#port = channel.port1;
    this.#port.onmessage = (message: MessageEvent) => void this.#onGameMessage(message.data);
    // Le jeu n'a pas d'origine (iframe sans allow-same-origin) : seule la cible '*' l'atteint.
    game.postMessage(
      {
        type: 'sdk:welcome',
        payload: { protocol: hello.data.payload.protocol, state: this.#hooks.state() },
      },
      '*',
      [channel.port2],
    );
  };

  async #onGameMessage(raw: unknown): Promise<void> {
    const parsed = parseGameMessage(raw);
    if (!parsed.ok) {
      this.#refuse(raw, parsed.error.code, parsed.error.message);
      return;
    }
    const message = parsed.message;
    if (message.form === 'response') return this.#settle(message);

    if (message.type === 'sdk:pong') return;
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
      this.#port?.postMessage({ re: message.id, ...ack });
    } else if (!ack.ok) {
      this.#emit('sdk:error', { ...ack.error, about: message.type });
    }
  }

  #settle(response: Extract<PortMessage, { form: 'response' }>): void {
    const pending = this.#pending.get(response.re);
    if (!pending) return;
    this.#pending.delete(response.re);
    pending.resolve(
      response.ok ? { ok: true, data: response.data } : { ok: false, error: response.error },
    );
  }

  #refuse(raw: unknown, code: ErrorCode, message: string): void {
    const fields = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    const about = typeof fields.type === 'string' ? fields.type.slice(0, ABOUT_MAX_LENGTH) : '';
    this.#emit('sdk:error', { code, about, message: message.slice(0, 500) });
    // Une requête refusée reçoit aussi sa réponse : la promesse du jeu n'attend pas 5 s.
    if (Number.isInteger(fields.id) && (fields.id as number) >= 0 && !('re' in fields)) {
      this.#port?.postMessage({ re: fields.id, ok: false, error: { code, message } });
    }
  }

  #emit(type: string, payload: unknown): void {
    this.#port?.postMessage({ type, payload });
  }
}
