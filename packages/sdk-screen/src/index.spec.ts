import { SDK_LOG_MAX_LENGTH } from '@capslock/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeConsole, FakeWindow, gameState, player } from '../test/fake-console.ts';
import { PENDING_LOGS_MAX } from './error-reporter.ts';
import { PROTOCOL_VERSION, SDK_VERSION, SdkError, connect } from './index.ts';

let window: FakeWindow;
let fake: FakeConsole;

beforeEach(() => {
  window = new FakeWindow();
  fake = new FakeConsole();
  vi.stubGlobal('window', window);
});

afterEach(() => {
  fake.close();
  vi.unstubAllGlobals();
});

describe('poignée de main', () => {
  it('envoie sdk:hello à la page parente', () => {
    void connect();
    expect(window.parent.postMessage).toHaveBeenCalledWith(
      { type: 'sdk:hello', payload: { protocol: PROTOCOL_VERSION, sdkVersion: SDK_VERSION } },
      '*',
    );
  });

  it('se résout à sdk:welcome et garde l’état du salon', async () => {
    const connecting = connect();
    const state = gameState();
    fake.welcome(window, state);
    const sdk = await connecting;
    expect(sdk.protocol).toBe(1);
    expect(sdk.state).toEqual(state);
  });

  it('ignore un message qui ne vient pas de la page parente', async () => {
    const connecting = connect();
    const other = new FakeConsole();
    window.receive({ type: 'sdk:welcome', payload: { protocol: 1, state: gameState() } }, {}, [
      other.gamePort,
    ]);
    window.receive({ type: 'sdk:incompatible', payload: { supported: [2] } }, {});
    fake.welcome(window);
    await connecting;
    fake.send({ type: 'sdk:ping', payload: {} });
    expect(await fake.next()).toEqual({ type: 'sdk:pong', payload: {} });
    expect(other.received).toEqual([]);
    other.close();
  });

  it('ignore un sdk:welcome sans port ou invalide', async () => {
    const connecting = connect();
    window.receive({ type: 'sdk:welcome', payload: { protocol: 1, state: gameState() } });
    window.receive({ type: 'sdk:welcome', payload: { protocol: 0 } }, window.parent, [
      fake.gamePort,
    ]);
    fake.welcome(window);
    await expect(connecting).resolves.toBeDefined();
  });

  it('est rejetée après sdk:incompatible', async () => {
    const connecting = connect();
    window.receive({ type: 'sdk:incompatible', payload: { supported: [2, 3] } });
    await expect(connecting).rejects.toBeInstanceOf(SdkError);
    await expect(connecting).rejects.toMatchObject({
      code: 'protocol-version',
      message: expect.stringContaining('2, 3'),
    });
  });
});

describe('canal ouvert', () => {
  async function connected() {
    const connecting = connect();
    fake.welcome(window);
    return connecting;
  }

  it('répond seul à sdk:ping par sdk:pong', async () => {
    await connected();
    fake.send({ type: 'sdk:ping', payload: {} });
    expect(await fake.next()).toEqual({ type: 'sdk:pong', payload: {} });
  });

  it('accepte un joueur et garde sa manette sans gestionnaire du jeu', async () => {
    await connected();
    fake.send({ id: 0, type: 'player:join', payload: { player } });
    expect(await fake.next()).toEqual({ re: 0, ok: true, data: { accept: true } });
    fake.send({ id: 1, type: 'player:resume', payload: { player } });
    expect(await fake.next()).toEqual({ re: 1, ok: true, data: {} });
  });
});

describe('erreurs non gérées', () => {
  it('envoie une erreur du jeu dans sdk:log', async () => {
    const connecting = connect();
    fake.welcome(window);
    await connecting;
    window.raise('error', { error: new TypeError('x is undefined') });
    const log = (await fake.next()) as { type: string; payload: { message: string } };
    expect(log.type).toBe('sdk:log');
    expect(log.payload.message).toContain('TypeError: x is undefined');
  });

  it('envoie une promesse rejetée sans gestionnaire et une erreur sans objet', async () => {
    const connecting = connect();
    fake.welcome(window);
    await connecting;
    window.raise('unhandledrejection', { reason: 'réseau coupé' });
    expect(await fake.next()).toEqual({
      type: 'sdk:log',
      payload: {
        level: 'error',
        message: 'Promesse rejetée sans gestionnaire : réseau coupé',
      },
    });
    window.raise('error', { message: 'Script error.' });
    expect(await fake.next()).toEqual({
      type: 'sdk:log',
      payload: { level: 'error', message: 'Script error.' },
    });
  });

  it('garde les erreurs du chargement et les envoie à l’ouverture du canal', async () => {
    const connecting = connect();
    for (let i = 0; i < PENDING_LOGS_MAX + 5; i++) {
      window.raise('error', { message: `erreur ${i}` });
    }
    fake.welcome(window);
    await connecting;
    await vi.waitFor(() => expect(fake.received).toHaveLength(PENDING_LOGS_MAX));
    expect(fake.received[0]).toEqual({
      type: 'sdk:log',
      payload: { level: 'error', message: 'erreur 0' },
    });
  });

  it('coupe un message trop long', async () => {
    const connecting = connect();
    fake.welcome(window);
    await connecting;
    window.raise('error', { message: 'a'.repeat(SDK_LOG_MAX_LENGTH + 10) });
    const log = (await fake.next()) as { payload: { message: string } };
    expect(log.payload.message).toHaveLength(SDK_LOG_MAX_LENGTH);
  });
});
