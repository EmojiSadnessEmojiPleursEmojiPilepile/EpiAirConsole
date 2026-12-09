import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeConsole, player } from '../test/fake-console.ts';
import { Channel, REQUEST_TIMEOUT_MS, type ChannelHandlers } from './channel.ts';
import { SdkError } from './errors.ts';

const layout = {
  id: 'main',
  portrait: { columns: 1, rows: 1, positions: { jump: { x: 0, y: 0, w: 1, h: 1 } } },
  components: [{ id: 'jump', kind: 'button' as const, label: { fr: 'Sauter', en: 'Jump' } }],
};

let fake: FakeConsole;

function open(handlers: Partial<ChannelHandlers> = {}): Channel {
  fake = new FakeConsole();
  return new Channel(fake.gamePort, { onEvent: () => {}, onRequest: () => ({}), ...handlers });
}

afterEach(() => {
  fake.close();
  vi.useRealTimers();
});

describe('requêtes du jeu', () => {
  it('donne un id croissant à chaque requête', async () => {
    const channel = open();
    void channel.request('controller:set', { target: 'all', layout });
    await fake.next();
    void channel.request('match:end', { results: [] });
    await fake.next();
    expect(fake.received).toEqual([
      { id: 0, type: 'controller:set', payload: { target: 'all', layout } },
      { id: 1, type: 'match:end', payload: { results: [] } },
    ]);
  });

  it('résout la promesse avec la réponse re', async () => {
    const channel = open();
    const first = channel.request('match:end', { results: [] });
    const second = channel.request('match:end', { results: [] });
    await vi.waitFor(() => expect(fake.received).toHaveLength(2));
    fake.send({ re: 1, ok: true, data: {} });
    fake.send({ re: 0, ok: true, data: {} });
    await expect(first).resolves.toEqual({});
    await expect(second).resolves.toEqual({});
  });

  it('rejette la promesse avec l’erreur de la réponse', async () => {
    const channel = open();
    const request = channel.request('achievement:unlock', {
      playerId: 'p1',
      achievementId: 'first-blood',
    });
    await fake.next();
    fake.send({ re: 0, ok: false, error: { code: 'forbidden', message: 'Non.' } });
    await expect(request).rejects.toEqual(new SdkError('forbidden', 'Non.'));
    await expect(request).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('rejette une requête sans réponse après 5 s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const channel = open();
    const request = channel.request('match:end', { results: [] });
    const check = expect(request).rejects.toMatchObject({ code: 'timeout' });
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    await check;
  });

  it('ignore une réponse inconnue et un message invalide', async () => {
    const channel = open();
    const request = channel.request('match:end', { results: [] });
    await fake.next();
    fake.send({ re: 42, ok: true, data: {} });
    fake.send('n’importe quoi');
    fake.send({ re: 0, ok: true, data: { done: true } });
    await expect(request).resolves.toEqual({ done: true });
  });
});

describe('messages de la console', () => {
  it('donne chaque événement au gestionnaire', async () => {
    const onEvent = vi.fn();
    open({ onEvent });
    fake.send({ type: 'player:left', payload: { playerId: 'p1', reason: 'left' } });
    await vi.waitFor(() =>
      expect(onEvent).toHaveBeenCalledWith({
        type: 'player:left',
        payload: { playerId: 'p1', reason: 'left' },
      }),
    );
  });

  it('répond à une requête avec le résultat du gestionnaire', async () => {
    open({ onRequest: async () => ({ accept: false }) });
    fake.send({ id: 7, type: 'player:join', payload: { player } });
    expect(await fake.next()).toEqual({ re: 7, ok: true, data: { accept: false } });
  });

  it('répond par une erreur si le gestionnaire échoue', async () => {
    open({
      onRequest: () => {
        throw new Error('Plus de place.');
      },
    });
    fake.send({ id: 3, type: 'player:resume', payload: { player } });
    expect(await fake.next()).toEqual({
      re: 3,
      ok: false,
      error: { code: 'internal', message: 'Plus de place.' },
    });
  });
});
