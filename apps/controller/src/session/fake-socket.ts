import type { SessionSocket } from './controller-session';

type Listener = (...args: never[]) => void;

// Socket simulée pour les tests : le test choisit la réponse du serveur à chaque message.
export class FakeSocket implements SessionSocket {
  connected = false;
  sent: { type: string; payload: unknown }[] = [];
  answer: (message: { type: string; payload: unknown }) => unknown = () => undefined;
  private readonly listeners = new Map<string, Set<Listener>>();
  connectOnRequest = true;

  connect(): void {
    if (this.connected || !this.connectOnRequest) return;
    this.connected = true;
    this.fire('connect');
  }

  disconnect(): void {
    this.drop('io client disconnect');
  }

  drop(reason: string): void {
    if (!this.connected) return;
    this.connected = false;
    this.fire('disconnect', reason);
  }

  on(event: string, listener: Listener): void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
  }

  once(event: string, listener: () => void): void {
    const wrapper = () => {
      this.listeners.get(event)?.delete(wrapper);
      listener();
    };
    this.on(event, wrapper);
  }

  emit(_event: string, message: { type: string; payload: unknown }): void {
    this.sent.push(message);
  }

  emitWithAck(_event: string, message: { type: string; payload: unknown }): Promise<unknown> {
    this.sent.push(message);
    return Promise.resolve(this.answer(message));
  }

  receive(type: string, payload: unknown): void {
    this.fire('message', { v: 1, type, payload });
  }

  private fire(event: string, ...args: unknown[]): void {
    for (const listener of [...(this.listeners.get(event) ?? [])]) {
      (listener as (...values: unknown[]) => void)(...args);
    }
  }
}

export class MemoryStorage {
  readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
}
