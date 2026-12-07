import {
  consoleEvents,
  consoleRequestResponses,
  consoleRequests,
  gameEvents,
  gameRequestResponses,
  gameRequests,
  parseConsoleMessage,
} from '@capslock/protocol';
import type { z } from 'zod';
import { SdkError } from './errors.ts';

export const REQUEST_TIMEOUT_MS = 5000;

type GameEvents = typeof gameEvents;
type GameRequests = typeof gameRequests;
type ConsoleEvents = typeof consoleEvents;
type ConsoleRequests = typeof consoleRequests;

export type GameEventType = keyof GameEvents;
export type GameRequestType = keyof GameRequests;
export type ConsoleEventType = keyof ConsoleEvents;
export type ConsoleRequestType = keyof ConsoleRequests;

export type ConsoleEvent = {
  [T in ConsoleEventType]: { type: T; payload: z.output<ConsoleEvents[T]> };
}[ConsoleEventType];

export type ConsoleRequest = {
  [T in ConsoleRequestType]: { type: T; payload: z.output<ConsoleRequests[T]> };
}[ConsoleRequestType];

export type ConsoleRequestAnswer<T extends ConsoleRequestType> = z.input<
  (typeof consoleRequestResponses)[T]
>;

export type ChannelHandlers = {
  onEvent: (event: ConsoleEvent) => void;
  onRequest: (request: ConsoleRequest) => unknown;
};

type Pending = {
  resolve: (data: unknown) => void;
  reject: (error: SdkError) => void;
  timer: ReturnType<typeof setTimeout>;
};

export class Channel {
  readonly #port: MessagePort;
  readonly #handlers: ChannelHandlers;
  readonly #pending = new Map<number, Pending>();
  #nextId = 0;

  constructor(port: MessagePort, handlers: ChannelHandlers) {
    this.#port = port;
    this.#handlers = handlers;
    // onmessage démarre le port ; addEventListener demanderait port.start().
    port.onmessage = (event: MessageEvent) => void this.#receive(event.data);
  }

  emit<T extends GameEventType>(type: T, payload: z.input<GameEvents[T]>): void {
    this.#port.postMessage({ type, payload });
  }

  request<T extends GameRequestType>(
    type: T,
    payload: z.input<GameRequests[T]>,
  ): Promise<z.output<(typeof gameRequestResponses)[T]>> {
    const id = this.#nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new SdkError('timeout', `La console n'a pas répondu à ${type}.`));
      }, REQUEST_TIMEOUT_MS);
      this.#pending.set(id, { resolve: resolve as (data: unknown) => void, reject, timer });
      this.#port.postMessage({ id, type, payload });
    });
  }

  async #receive(raw: unknown): Promise<void> {
    const parsed = parseConsoleMessage(raw);
    if (!parsed.ok) return;
    const message = parsed.message;

    if (message.form === 'response') {
      const pending = this.#pending.get(message.re);
      if (!pending) return;
      this.#pending.delete(message.re);
      clearTimeout(pending.timer);
      if (message.ok) pending.resolve(message.data);
      else pending.reject(new SdkError(message.error.code, message.error.message));
      return;
    }

    if (message.form === 'event') {
      this.#handlers.onEvent({ type: message.type, payload: message.payload } as ConsoleEvent);
      return;
    }

    try {
      const data = await this.#handlers.onRequest({
        type: message.type,
        payload: message.payload,
      } as ConsoleRequest);
      this.#port.postMessage({ re: message.id, ok: true, data });
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      this.#port.postMessage({
        re: message.id,
        ok: false,
        error: { code: 'internal', message: text.slice(0, 500) },
      });
    }
  }
}
