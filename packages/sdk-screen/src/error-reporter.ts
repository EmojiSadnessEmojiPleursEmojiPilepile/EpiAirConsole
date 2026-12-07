import { SDK_LOG_MAX_LENGTH } from '@capslock/protocol';

export const PENDING_LOGS_MAX = 20;

export type LogEntry = { level: 'error'; message: string };
type Send = (entry: LogEntry) => void;

function describe(value: unknown): string {
  if (value instanceof Error) return value.stack ?? `${value.name}: ${value.message}`;
  return String(value);
}

// Les erreurs du chargement, avant l'ouverture du port, sont gardées puis envoyées.
export class ErrorReporter {
  readonly #pending: LogEntry[] = [];
  #send: Send | null = null;

  constructor(target: EventTarget) {
    target.addEventListener('error', (event) => {
      const { error, message } = event as ErrorEvent;
      this.#report(error === undefined || error === null ? message : describe(error));
    });
    target.addEventListener('unhandledrejection', (event) => {
      this.#report(
        `Promesse rejetée sans gestionnaire : ${describe((event as PromiseRejectionEvent).reason)}`,
      );
    });
  }

  attach(send: Send): void {
    this.#send = send;
    for (const entry of this.#pending.splice(0)) send(entry);
  }

  #report(text: string): void {
    const entry: LogEntry = { level: 'error', message: text.slice(0, SDK_LOG_MAX_LENGTH) };
    if (this.#send) this.#send(entry);
    else if (this.#pending.length < PENDING_LOGS_MAX) this.#pending.push(entry);
  }
}
