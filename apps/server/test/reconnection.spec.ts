import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  connectClient,
  joinRoom,
  openRoom,
  request,
  startServer,
  waitFor,
  type TestServer,
} from './helpers.ts';

let server: TestServer;

// Délais courts : les règles sont les mêmes, les tests restent rapides.
beforeEach(async () => {
  server = await startServer({
    timings: { gracePeriodMs: 300, hostDelayMs: 100, consoleGraceMs: 200, inactiveRoomMs: 5_000 },
  });
});

afterEach(() => server.close());

async function openWithToken() {
  const consoleSocket = await connectClient(server.port, '/console');
  const ack = (await request(consoleSocket, 'room:create', { locale: 'fr' })) as {
    data: { code: string; consoleToken: string };
  };
  return { console: consoleSocket, ...ack.data };
}

describe('reprise d’une manette', () => {
  it('rend le même identifiant et prévient le salon', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Zoé');
    const disconnected = waitFor(consoleSocket, 'room:player-disconnected');
    player.socket.disconnect();
    expect((await disconnected).payload).toEqual({ playerId: player.playerId });

    const resumed = waitFor(consoleSocket, 'room:player-resumed');
    const socket = await connectClient(server.port, '/controller');
    const ack = await request(socket, 'room:resume', { code, sessionToken: player.sessionToken });
    expect(ack).toEqual({
      ok: true,
      data: { playerId: player.playerId, sessionToken: player.sessionToken, isHost: true },
    });
    expect((await resumed).payload).toEqual({ playerId: player.playerId });
    expect(await request(socket, 'room:leave')).toEqual({ ok: true, data: {} });
  });

  it('retire le joueur absent après le délai de grâce', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Zoé');
    const left = waitFor(consoleSocket, 'room:player-left');
    player.socket.disconnect();
    expect((await left).payload).toEqual({ playerId: player.playerId, reason: 'timeout' });

    const socket = await connectClient(server.port, '/controller');
    const ack = await request(socket, 'room:resume', { code, sessionToken: player.sessionToken });
    expect(ack).toMatchObject({ ok: false, error: { code: 'unauthorized' } });
  });

  it('coupe l’ancien onglet quand un nouvel onglet reprend la session', async () => {
    const { code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Zoé');
    const cut = new Promise((resolve) => player.socket.once('disconnect', resolve));
    const socket = await connectClient(server.port, '/controller');
    const ack = await request(socket, 'room:resume', { code, sessionToken: player.sessionToken });
    expect(ack).toMatchObject({ ok: true, data: { playerId: player.playerId } });
    await cut;
    expect(await request(socket, 'room:leave')).toEqual({ ok: true, data: {} });
  });

  it('refuse la reprise à un joueur exclu', async () => {
    const { code } = await openRoom(server.port);
    const host = await joinRoom(server.port, code, 'Zoé');
    const guest = await joinRoom(server.port, code, 'Malo');
    await request(host.socket, 'room:kick', { playerId: guest.playerId });
    const socket = await connectClient(server.port, '/controller');
    const ack = await request(socket, 'room:resume', { code, sessionToken: guest.sessionToken });
    expect(ack).toMatchObject({ ok: false, error: { code: 'unauthorized' } });
  });
});

describe('rôle d’hôte', () => {
  it('passe au joueur suivant quand l’hôte reste absent', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    const host = await joinRoom(server.port, code, 'Zoé');
    const guest = await joinRoom(server.port, code, 'Malo');
    const changed = waitFor(consoleSocket, 'room:host-changed');
    host.socket.disconnect();
    expect((await changed).payload).toEqual({ hostPlayerId: guest.playerId });

    const socket = await connectClient(server.port, '/controller');
    const ack = await request(socket, 'room:resume', { code, sessionToken: host.sessionToken });
    expect(ack).toMatchObject({ ok: true, data: { isHost: false } });
  });

  it('se donne par l’hôte seulement', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    const host = await joinRoom(server.port, code, 'Zoé');
    const guest = await joinRoom(server.port, code, 'Malo');
    const refused = await request(guest.socket, 'room:transfer-host', { playerId: guest.playerId });
    expect(refused).toMatchObject({ ok: false, error: { code: 'forbidden' } });

    const changed = waitFor(consoleSocket, 'room:host-changed');
    const ack = await request(host.socket, 'room:transfer-host', { playerId: guest.playerId });
    expect(ack).toEqual({ ok: true, data: {} });
    expect((await changed).payload).toEqual({ hostPlayerId: guest.playerId });
  });
});

describe('reprise de la console', () => {
  it('garde le salon si la console revient avec son jeton', async () => {
    const room = await openWithToken();
    const player = await joinRoom(server.port, room.code, 'Zoé');
    room.console.disconnect();

    const socket = await connectClient(server.port, '/console');
    const wrong = await request(socket, 'room:resume-console', {
      code: room.code,
      consoleToken: player.sessionToken,
    });
    expect(wrong).toMatchObject({ ok: false, error: { code: 'unauthorized' } });

    const state = waitFor(socket, 'room:state');
    const ack = await request(socket, 'room:resume-console', {
      code: room.code,
      consoleToken: room.consoleToken,
    });
    expect(ack).toEqual({ ok: true, data: {} });
    expect((await state).payload).toMatchObject({ hostPlayerId: player.playerId });

    const left = waitFor(socket, 'room:player-left');
    await request(player.socket, 'room:leave');
    expect((await left).payload).toMatchObject({ playerId: player.playerId });
  });

  it('ferme le salon si la console ne revient pas à temps', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    const player = await joinRoom(server.port, code, 'Zoé');
    const closed = waitFor(player.socket, 'room:closed');
    consoleSocket.disconnect();
    expect((await closed).payload).toEqual({ reason: 'console-gone' });
    expect(await request(player.socket, 'room:leave')).toMatchObject({
      ok: false,
      error: { code: 'unauthorized' },
    });
  });
});
