import type { GameState } from '@capslock/protocol';
import { Channel, type ConsoleEvent, type ConsoleRequest } from './channel.ts';
import type { ErrorReporter } from './error-reporter.ts';

export class Sdk {
  readonly protocol: number;
  readonly #channel: Channel;
  #state: GameState;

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

  #onEvent(event: ConsoleEvent): void {
    if (event.type === 'sdk:ping') this.#channel.emit('sdk:pong', {});
  }

  // Réponse par défaut (ADR-0019) : accepter le joueur et garder sa manette actuelle.
  #onRequest(request: ConsoleRequest): unknown {
    return request.type === 'player:join' ? { accept: true } : {};
  }
}
