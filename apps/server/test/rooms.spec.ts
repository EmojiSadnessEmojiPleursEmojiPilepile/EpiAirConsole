import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  connectClient,
  joinRoom,
  openRoom,
  record,
  request,
  settle,
  startServer,
  waitFor,
  type TestServer,
} from './helpers.ts';

let server: TestServer;

beforeEach(async () => {
  server = await startServer();
});

afterEach(() => server.close());

const avatar = { type: 'preset', id: 'robot-01' };

describe('création d’un salon', () => {
  it('rend un code de 8 chiffres et un jeton de console, puis envoie l’état', async () => {
    const consoleSocket = await connectClient(server.port, '/console');
    const state = waitFor(consoleSocket, 'room:state');
    const ack = await request(consoleSocket, 'room:create', { locale: 'fr' });
    expect(ack).toMatchObject({
      ok: true,
      data: { code: expect.stringMatching(/^\d{8}$/), consoleToken: expect.any(String) },
    });
    expect((await state).payload).toEqual({
      players: [],
      hostPlayerId: null,
      state: 'lobby',
      currentGameId: null,
      proposals: [],
      paused: false,
      devMode: false,
    });
  });

  it('refuse un deuxième salon sur la même console', async () => {
    const { console: consoleSocket } = await openRoom(server.port);
    const ack = await request(consoleSocket, 'room:create', { locale: 'fr' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  it('limite la création à 5 salons par minute et par adresse IP', async () => {
    for (let i = 0; i < 5; i++) await openRoom(server.port);
    const consoleSocket = await connectClient(server.port, '/console');
    const ack = await request(consoleSocket, 'room:create', { locale: 'fr' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'rate-limited' } });
  });
});

describe('arrivée des joueurs', () => {
  it('donne le rôle d’hôte au premier joueur seulement', async () => {
    const { code } = await openRoom(server.port);
    const first = await joinRoom(server.port, code, 'Zoé');
    const second = await joinRoom(server.port, code, 'Malo');
    expect(first).toMatchObject({ isHost: true, playerId: expect.any(String) });
    expect(second.isHost).toBe(false);
    expect(second.sessionToken).not.toBe(first.sessionToken);
  });

  it('garde le champ simulated et le diffuse dans room:state', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    const state = waitFor(consoleSocket, 'room:state');
    const player = await joinRoom(server.port, code, 'Robot', true);
    expect((await state).payload).toMatchObject({
      hostPlayerId: player.playerId,
      players: [{ playerId: player.playerId, nickname: 'Robot', simulated: true, color: 0 }],
    });
  });

  it('donne à chaque joueur une couleur et une forme que personne d’autre n’a', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    await joinRoom(server.port, code, 'Zoé');
    await joinRoom(server.port, code, 'Malo');
    const states = record(consoleSocket);
    await joinRoom(server.port, code, 'Inès');
    await settle();
    const last = states.filter((message) => message.type === 'room:state').at(-1)!;
    const players = last.payload.players as { color: number; shape: number }[];
    expect(players.map((player) => player.color)).toEqual([0, 1, 2]);
    expect(players.map((player) => player.shape)).toEqual([0, 1, 2]);
  });

  it('ne diffuse jamais le jeton de session', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    const received = record(consoleSocket);
    const first = await joinRoom(server.port, code, 'Zoé');
    const seen = record(first.socket);
    const second = await joinRoom(server.port, code, 'Malo');
    await settle();
    const text = JSON.stringify([...received, ...seen]);
    expect(received.map((m) => m.type)).toContain('room:player-joined');
    expect(text).not.toContain(first.sessionToken);
    expect(text).not.toContain(second.sessionToken);
  });

  it('refuse le 9ᵉ joueur avec un message clair', async () => {
    const { code } = await openRoom(server.port);
    for (let i = 0; i < 8; i++) await joinRoom(server.port, code, `Joueur ${i}`);
    const socket = await connectClient(server.port, '/controller');
    const ack = await request(socket, 'room:join', {
      code,
      nickname: 'Neuf',
      avatar,
      simulated: false,
    });
    expect(ack).toMatchObject({
      ok: false,
      error: { code: 'room-full', message: expect.stringContaining('8') },
    });
  });

  it('compte les manettes simulées dans la limite de 8 joueurs', async () => {
    const { code } = await openRoom(server.port);
    for (let i = 0; i < 4; i++) await joinRoom(server.port, code, `Vrai ${i}`);
    for (let i = 0; i < 4; i++) await joinRoom(server.port, code, `Simulée ${i}`, true);
    const socket = await connectClient(server.port, '/controller');
    const ack = await request(socket, 'room:join', {
      code,
      nickname: 'Neuf',
      avatar,
      simulated: true,
    });
    expect(ack).toMatchObject({ ok: false, error: { code: 'room-full' } });
  });

  it('bloque l’adresse IP après 10 codes faux en une minute', async () => {
    const socket = await connectClient(server.port, '/controller');
    const wrong = { code: '00000000', nickname: 'Zoé', avatar, simulated: false };
    for (let i = 0; i < 10; i++) {
      expect(await request(socket, 'room:join', wrong)).toMatchObject({
        error: { code: 'room-not-found' },
      });
    }
    const { code } = await openRoom(server.port);
    const ack = await request(socket, 'room:join', { ...wrong, code });
    expect(ack).toMatchObject({ ok: false, error: { code: 'rate-limited' } });
  });
});

describe('départ et exclusion', () => {
  it('retire le joueur qui part et le signale à tous', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    await joinRoom(server.port, code, 'Zoé');
    const second = await joinRoom(server.port, code, 'Malo');
    const left = waitFor(consoleSocket, 'room:player-left');
    expect(await request(second.socket, 'room:leave')).toEqual({ ok: true, data: {} });
    expect((await left).payload).toEqual({ playerId: second.playerId, reason: 'left' });
  });

  it('laisse seulement l’hôte exclure un joueur', async () => {
    const { code } = await openRoom(server.port);
    const host = await joinRoom(server.port, code, 'Zoé');
    const guest = await joinRoom(server.port, code, 'Malo');
    const refused = await request(guest.socket, 'room:kick', { playerId: host.playerId });
    expect(refused).toMatchObject({ ok: false, error: { code: 'forbidden' } });

    const left = waitFor(host.socket, 'room:player-left');
    expect(await request(host.socket, 'room:kick', { playerId: guest.playerId })).toMatchObject({
      ok: true,
    });
    expect((await left).payload).toEqual({ playerId: guest.playerId, reason: 'kicked' });
    const after = await request(guest.socket, 'room:leave');
    expect(after).toMatchObject({ ok: false, error: { code: 'unauthorized' } });
  });
});

describe('isolation des salons', () => {
  it('n’envoie aucun message d’un salon à un autre', async () => {
    const roomA = await openRoom(server.port);
    const roomB = await openRoom(server.port);
    const playerB = await joinRoom(server.port, roomB.code, 'Malo');
    await settle();
    const seenByB = record(roomB.console);
    const seenByPlayerB = record(playerB.socket);

    const playerA = await joinRoom(server.port, roomA.code, 'Zoé');
    await joinRoom(server.port, roomA.code, 'Lou');
    await request(playerA.socket, 'room:leave');
    await settle();
    expect(seenByB).toEqual([]);
    expect(seenByPlayerB).toEqual([]);
  });
});

describe('filtrage des pseudos', () => {
  it('refuse un pseudo injurieux avec nickname-rejected', async () => {
    const { code } = await openRoom(server.port);
    const socket = await connectClient(server.port, '/controller');
    const ack = await request(socket, 'room:join', {
      code,
      nickname: 'C0nnard',
      avatar,
      simulated: false,
    });
    expect(ack).toMatchObject({ ok: false, error: { code: 'nickname-rejected' } });
  });

  it('diffuse le pseudo nettoyé', async () => {
    const { console: consoleSocket, code } = await openRoom(server.port);
    const joined = waitFor(consoleSocket, 'room:player-joined');
    await joinRoom(server.port, code, 'Zo\u200bé');
    expect((await joined).payload).toMatchObject({ player: { nickname: 'Zoé' } });
  });
});
