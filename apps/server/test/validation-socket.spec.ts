import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { joinRoom, openRoom, request, startServer, waitFor, type TestServer } from './helpers.ts';

let server: TestServer;

beforeEach(async () => {
  server = await startServer({ flood: { cutoffMs: 300 } });
});

afterEach(() => server.close());

// Tout message avec accusé compte pour le débit, même s'il est refusé ensuite.
const input = (socket: Parameters<typeof request>[0]) =>
  request(socket, 'controller:input', { c: 'jump', k: 'down' });
const turn = (socket: Parameters<typeof request>[0]) =>
  request(socket, 'game:turn', { playerId: 'inconnu' });

describe('règle 6 : débit des manettes', () => {
  it('refuse le 11ᵉ message d’une rafale avec rate-limited', async () => {
    const { code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Zoé');
    // room:join a déjà pris un jeton : 9 messages passent, le flot suivant est refusé.
    const acks = await Promise.all(Array.from({ length: 20 }, () => input(player.socket)));
    const codes = acks.map((ack) => (ack as { error: { code: string } }).error.code);
    expect(codes.slice(0, 9)).toEqual(Array(9).fill('invalid-state'));
    expect(codes).toContain('rate-limited');
  });

  it('limite aussi le débit d’une manette simulée', async () => {
    const { code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Robot', true);
    const acks = await Promise.all(Array.from({ length: 20 }, () => input(player.socket)));
    const codes = acks.map((ack) => (ack as { error: { code: string } }).error.code);
    expect(codes).toContain('rate-limited');
  });

  it('coupe la socket d’une manette qui dépasse trop longtemps', async () => {
    const { code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Zoé');
    const cut = new Promise((resolve) => player.socket.once('disconnect', resolve));
    const flood = setInterval(() => player.socket.emit('message', { v: 1 }), 2);
    expect(await cut).toBe('io server disconnect');
    clearInterval(flood);
  });

  it('ne limite pas la console', async () => {
    const { console: consoleSocket } = await openRoom(server.port);
    const acks = await Promise.all(Array.from({ length: 30 }, () => turn(consoleSocket)));
    expect(acks).not.toContainEqual(
      expect.objectContaining({ error: expect.objectContaining({ code: 'rate-limited' }) }),
    );
    expect(acks).toHaveLength(30);
  });
});

describe('règles 1, 2, 3 et 7 sur une vraie socket', () => {
  it('refuse un message de jeu sans session', async () => {
    const { code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Zoé');
    await request(player.socket, 'room:leave');
    const ack = await request(player.socket, 'controller:input', { c: 'jump', k: 'down' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'unauthorized' } });
  });

  it('refuse un message hors schéma', async () => {
    const { code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Zoé');
    const ack = await request(player.socket, 'controller:input', { c: 'Jump!', k: 'down' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-payload' } });
  });

  it('refuse une entrée quand aucune manette n’est affichée', async () => {
    const { code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Zoé');
    const ack = await request(player.socket, 'controller:input', { c: 'jump', k: 'down' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  it('refuse le lancement d’une partie par un joueur qui n’est pas l’hôte', async () => {
    const { code } = await openRoom(server.port);
    await joinRoom(server.port, code, 'Zoé');
    const guest = await joinRoom(server.port, code, 'Malo');
    const ack = await request(guest.socket, 'game:launch');
    expect(ack).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  });

  it('envoie error quand le message n’attend pas de réponse', async () => {
    const { code } = await openRoom(server.port);
    await joinRoom(server.port, code, 'Zoé');
    const guest = await joinRoom(server.port, code, 'Malo');
    const error = waitFor(guest.socket, 'error');
    guest.socket.emit('message', { v: 1, type: 'game:pause', payload: {} });
    expect((await error).payload).toMatchObject({ code: 'forbidden' });
  });
});
