import type { GameState } from '@capslock/protocol';
import { vi } from 'vitest';

const options = {
  colorblindMode: 'none',
  textSize: 'normal',
  slowMode: false,
  soundCaptions: false,
  noFlashing: false,
  noVibration: false,
  gestureButtons: false,
} as const;

export const player = {
  playerId: 'p1',
  nickname: 'Zoé',
  avatar: { type: 'preset', id: 'robot-01' },
  color: 0,

  shape: 0,
  status: 'connected',
  simulated: false,
} as const;

export function gameState(): GameState {
  return {
    players: [{ ...player }],
    hostPlayerId: 'p1',
    locale: 'fr',
    accessibility: { room: { ...options }, players: { p1: { ...options } } },
    assetsUrl: '/assets/bank/',
  };
}

// Faux `window` de l'iframe : le SDK écoute ses événements et parle à `parent`.
export class FakeWindow extends EventTarget {
  readonly parent = { postMessage: vi.fn() };

  receive(data: unknown, source: unknown = this.parent, ports: MessagePort[] = []): void {
    this.dispatchEvent(Object.assign(new Event('message'), { data, source, ports }));
  }

  raise(type: 'error' | 'unhandledrejection', fields: Record<string, unknown>): void {
    this.dispatchEvent(Object.assign(new Event(type), fields));
  }
}

// Côté console du port : garde les messages reçus et répond à la place de la console.
export class FakeConsole {
  readonly received: unknown[] = [];
  readonly port: MessagePort;
  readonly gamePort: MessagePort;

  constructor() {
    const channel = new MessageChannel();
    this.port = channel.port1;
    this.gamePort = channel.port2;
    this.port.onmessage = (event: MessageEvent) => this.received.push(event.data);
  }

  welcome(window: FakeWindow, state: GameState = gameState()): void {
    window.receive({ type: 'sdk:welcome', payload: { protocol: 1, state } }, window.parent, [
      this.gamePort,
    ]);
  }

  send(message: unknown): void {
    this.port.postMessage(message);
  }

  async next(): Promise<unknown> {
    const count = this.received.length;
    await vi.waitFor(() => {
      if (this.received.length <= count) throw new Error('Aucun message.');
    });
    return this.received.at(-1);
  }

  close(): void {
    this.port.close();
    this.gamePort.close();
  }
}
