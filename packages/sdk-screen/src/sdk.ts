import { assetSrcset, assetUrl } from '@capslock/protocol';
import type {
  AccessibilityOptions,
  ComponentState,
  GameState,
  Layout,
  PublicPlayer,
  consoleEvents,
  gameEvents,
  gameRequests,
} from '@capslock/protocol';
import type { z } from 'zod';
import { Channel, type ConsoleEvent, type ConsoleRequest } from './channel.ts';
import type { ErrorReporter } from './error-reporter.ts';
import { InputState } from './input-state.ts';

type EventPayload<T extends keyof typeof consoleEvents> = z.output<(typeof consoleEvents)[T]>;

export type PlayerInput = Omit<EventPayload<'player:input'>, 'playerId'>;
export type LeaveReason = EventPayload<'player:left'>['reason'];
export type RefusedEvent = EventPayload<'sdk:error'>;
export type MatchResult = z.input<(typeof gameRequests)['match:end']>['results'][number];
export type PrivateUpdate = Omit<z.input<(typeof gameEvents)['player:private']>, 'playerId'>;

export type SdkEvents = {
  input: [playerId: string, input: PlayerInput];
  'player-disconnected': [player: PublicPlayer];
  'player-left': [player: PublicPlayer, reason: LeaveReason];
  'host-changed': [player: PublicPlayer | null];
  'accessibility-changed': [playerId: string, options: AccessibilityOptions];
  paused: [];
  resumed: [];
  error: [error: RefusedEvent];
};
export type SdkEventName = keyof SdkEvents;
type Handler<E extends SdkEventName> = (...args: SdkEvents[E]) => void;

export type JoinAnswer = { accept: boolean; layout?: Layout };
export type ResumeAnswer = { layout?: Layout };
type JoinHandler = (player: PublicPlayer) => JoinAnswer | Promise<JoinAnswer>;
type ResumeHandler = (player: PublicPlayer) => ResumeAnswer | Promise<ResumeAnswer>;

export class Sdk {
  readonly protocol: number;
  readonly #channel: Channel;
  readonly #handlers = new Map<SdkEventName, Set<(...args: never[]) => void>>();
  #state: GameState;
  #onPlayerJoin: JoinHandler | null = null;
  #onPlayerResume: ResumeHandler | null = null;

  readonly input = new InputState();

  readonly players = {
    list: (): PublicPlayer[] => this.#state.players.map((player) => ({ ...player })),
  };

  readonly accessibility = {
    get: (playerId: string): AccessibilityOptions | undefined => {
      const options = this.#state.accessibility.players[playerId];
      return options ? { ...options } : undefined;
    },
    room: (): AccessibilityOptions => ({ ...this.#state.accessibility.room }),
  };

  // Banque d'assets partagée (ADR-0016). La page du jeu vient du site de la console :
  // l'adresse relative pointe vers la banque, même dans l'iframe sans allow-same-origin.
  readonly assets = {
    url: (id: string, density = 1): string => assetUrl(id, density),
    srcset: (id: string): string => assetSrcset(id),
  };

  readonly controllers = {
    set: async (layout: Layout, options: { to?: string[] } = {}): Promise<void> => {
      const target = options.to ?? 'all';
      await this.#channel.request('controller:set', { target, layout });
      const changed = target === 'all' ? this.#state.players.map((p) => p.playerId) : target;
      for (const playerId of changed) this.input.reset(playerId);
    },
    // Grise ('disabled'), met en avant ('highlighted') ou remet ('normal') un composant.
    state: async (
      component: string,
      state: ComponentState,
      options: { to?: string[] } = {},
    ): Promise<void> => {
      await this.#channel.request('controller:state', {
        target: options.to ?? 'all',
        component,
        state,
      });
    },
  };

  readonly match = {
    ready: (): void => this.#channel.emit('match:ready', {}),
    pause: (): void => this.#channel.emit('match:pause', {}),
    resume: (): void => this.#channel.emit('match:resume', {}),
    crash: (reason: string): void => this.#channel.emit('match:crashed', { reason }),
    end: async (results: MatchResult[]): Promise<void> => {
      await this.#channel.request('match:end', { results });
    },
  };

  readonly achievements = {
    unlock: async (playerId: string, achievementId: string): Promise<void> => {
      await this.#channel.request('achievement:unlock', { playerId, achievementId });
    },
  };

  readonly turns = {
    set: (playerId: string): void => this.#channel.emit('turn:set', { playerId }),
  };

  constructor(port: MessagePort, protocol: number, state: GameState, reporter: ErrorReporter) {
    this.protocol = protocol;
    this.#state = state;
    this.#channel = new Channel(port, {
      onEvent: (event) => this.#onEvent(event),
      onRequest: (request) => this.#onRequest(request),
    });
    reporter.attach((entry) => this.#channel.emit('sdk:log', entry));
  }

  get state(): Readonly<GameState> {
    return this.#state;
  }

  on<E extends SdkEventName>(event: E, handler: Handler<E>): () => void {
    const handlers = this.#handlers.get(event) ?? new Set();
    this.#handlers.set(event, handlers);
    handlers.add(handler as (...args: never[]) => void);
    return () => handlers.delete(handler as (...args: never[]) => void);
  }

  onPlayerJoin(handler: JoinHandler): void {
    this.#onPlayerJoin = handler;
  }

  onPlayerResume(handler: ResumeHandler): void {
    this.#onPlayerResume = handler;
  }

  sendPrivate(playerId: string, update: PrivateUpdate): void {
    this.#channel.emit('player:private', { playerId, ...update });
  }

  vibrate(playerId: string, pattern: number[]): void {
    this.#channel.emit('player:haptics', { playerId, pattern });
  }

  #fire<E extends SdkEventName>(event: E, ...args: SdkEvents[E]): void {
    for (const handler of this.#handlers.get(event) ?? []) {
      (handler as Handler<E>)(...args);
    }
  }

  #findPlayer(playerId: string): PublicPlayer | undefined {
    return this.#state.players.find((player) => player.playerId === playerId);
  }

  #onEvent(event: ConsoleEvent): void {
    switch (event.type) {
      case 'sdk:ping':
        return this.#channel.emit('sdk:pong', {});
      case 'player:input': {
        const { playerId, ...input } = event.payload;
        this.input.push(playerId, input);
        return this.#fire('input', playerId, input);
      }
      case 'player:disconnected': {
        this.input.reset(event.payload.playerId);
        const player = this.#findPlayer(event.payload.playerId);
        if (!player) return;
        player.status = 'disconnected';
        return this.#fire('player-disconnected', { ...player });
      }
      case 'player:left': {
        const player = this.#findPlayer(event.payload.playerId);
        if (!player) return;
        this.input.reset(player.playerId);
        this.#state.players = this.#state.players.filter((p) => p !== player);
        delete this.#state.accessibility.players[player.playerId];
        return this.#fire('player-left', { ...player }, event.payload.reason);
      }
      case 'room:host-changed': {
        this.#state.hostPlayerId = event.payload.hostPlayerId;
        const host = this.#findPlayer(event.payload.hostPlayerId);
        return this.#fire('host-changed', host ? { ...host } : null);
      }
      case 'accessibility:changed':
        this.#state.accessibility.players[event.payload.playerId] = event.payload.options;
        return this.#fire('accessibility-changed', event.payload.playerId, {
          ...event.payload.options,
        });
      case 'match:paused':
        this.input.setPaused(true);
        return this.#fire('paused');
      case 'match:resumed':
        this.input.setPaused(false);
        return this.#fire('resumed');
      case 'sdk:error':
        return this.#fire('error', event.payload);
    }
  }

  // Sans gestionnaire du jeu (ADR-0019) : le joueur est accepté et garde sa manette actuelle.
  async #onRequest(request: ConsoleRequest): Promise<JoinAnswer | ResumeAnswer> {
    const { player } = request.payload;
    // Le joueur revient ou arrive : son état d'entrée repart de zéro.
    this.input.reset(player.playerId);
    if (request.type === 'player:resume') {
      this.#remember(player);
      return this.#onPlayerResume ? await this.#onPlayerResume({ ...player }) : {};
    }
    const answer = this.#onPlayerJoin ? await this.#onPlayerJoin({ ...player }) : { accept: true };
    if (answer.accept) this.#remember(player);
    return answer;
  }

  #remember(player: PublicPlayer): void {
    const known = this.#state.players.some((p) => p.playerId === player.playerId);
    this.#state.players = known
      ? this.#state.players.map((p) => (p.playerId === player.playerId ? player : p))
      : [...this.#state.players, player];
  }
}
