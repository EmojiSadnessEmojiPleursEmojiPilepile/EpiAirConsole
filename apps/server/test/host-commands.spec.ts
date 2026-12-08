import type { Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { demoManifest } from './fixtures/manifest.ts';
import {
  joinRoom,
  openRoom,
  request,
  startServer,
  waitFor,
  type JoinedPlayer,
  type TestServer,
} from './helpers.ts';

// Chaque commande de gestion marche depuis la manette de l'hôte et depuis la console
// (protocole temps réel, section 9.3). L'exclusion et le transfert sont propres à l'hôte.
let server: TestServer;
let consoleSocket: Socket;
let host: JoinedPlayer;
let guest: JoinedPlayer;

beforeEach(async () => {
  server = await startServer({
    games: new Map([
      ['demo-game', demoManifest()],
      ['other-game', { ...demoManifest(), id: 'other-game' }],
    ]),
  });
  let code: string;
  ({ console: consoleSocket, code } = await openRoom(server.port));
  host = await joinRoom(server.port, code, 'Zoé');
  guest = await joinRoom(server.port, code, 'Malo');
});

afterEach(() => server.close());

const ok = { ok: true, data: {} };

async function finishMatch(): Promise<void> {
  expect(await request(consoleSocket, 'game:select', { gameId: 'demo-game' })).toEqual(ok);
  expect(await request(consoleSocket, 'game:launch')).toEqual(ok);
  expect(await request(consoleSocket, 'game:end', { results: [] })).toEqual(ok);
}

describe.each([
  ['la manette de l’hôte', () => host.socket],
  ['la console', () => consoleSocket],
])('commandes de gestion depuis %s', (_name, sender) => {
  it('choisit le jeu', async () => {
    const state = waitFor(guest.socket, 'room:state', (p) => p.currentGameId === 'demo-game');
    expect(await request(sender(), 'game:select', { gameId: 'demo-game' })).toEqual(ok);
    expect((await state).payload).toMatchObject({ state: 'lobby', currentGameId: 'demo-game' });
  });

  it('lance la partie', async () => {
    await request(sender(), 'game:select', { gameId: 'demo-game' });
    const started = waitFor(guest.socket, 'game:started');
    expect(await request(sender(), 'game:launch')).toEqual(ok);
    expect((await started).payload).toMatchObject({ gameId: 'demo-game' });
  });

  it('met en pause et reprend', async () => {
    await request(sender(), 'game:select', { gameId: 'demo-game' });
    await request(sender(), 'game:launch');
    const paused = waitFor(guest.socket, 'room:state', (p) => p.paused === true);
    expect(await request(sender(), 'game:pause')).toEqual(ok);
    await paused;
    const resumed = waitFor(guest.socket, 'room:state', (p) => p.paused === false);
    expect(await request(sender(), 'game:resume')).toEqual(ok);
    await resumed;
  });

  it('arrête la partie et revient au lobby, le jeu reste choisi', async () => {
    await request(sender(), 'game:select', { gameId: 'demo-game' });
    await request(sender(), 'game:launch');
    const state = waitFor(guest.socket, 'room:state', (p) => p.state === 'lobby');
    expect(await request(sender(), 'game:quit')).toEqual(ok);
    expect((await state).payload).toMatchObject({ currentGameId: 'demo-game', paused: false });
  });

  it('revient au lobby après les résultats', async () => {
    await finishMatch();
    const state = waitFor(guest.socket, 'room:state', (p) => p.state === 'lobby');
    expect(await request(sender(), 'game:quit')).toEqual(ok);
    await state;
  });

  it('refuse de quitter quand le salon est déjà au lobby', async () => {
    expect(await request(sender(), 'game:quit')).toMatchObject({
      ok: false,
      error: { code: 'invalid-state' },
    });
  });

  it('rejoue le même jeu après les résultats', async () => {
    await finishMatch();
    const started = waitFor(guest.socket, 'game:started');
    expect(await request(sender(), 'game:launch')).toEqual(ok);
    expect((await started).payload).toMatchObject({ gameId: 'demo-game' });
  });

  it('change de jeu après les résultats', async () => {
    await finishMatch();
    const state = waitFor(guest.socket, 'room:state', (p) => p.currentGameId === 'other-game');
    expect(await request(sender(), 'game:select', { gameId: 'other-game' })).toEqual(ok);
    expect((await state).payload).toMatchObject({ state: 'lobby', currentGameId: 'other-game' });
  });

  it('active et coupe le mode développeur pour tout le salon', async () => {
    const on = waitFor(guest.socket, 'room:state', (p) => p.devMode === true);
    expect(await request(sender(), 'room:dev-mode', { enabled: true })).toEqual(ok);
    await on;
    const off = waitFor(consoleSocket, 'room:state', (p) => p.devMode === false);
    expect(await request(sender(), 'room:dev-mode', { enabled: false })).toEqual(ok);
    await off;
  });
});

describe('commandes réservées à l’hôte', () => {
  it('refuse le mode développeur à un joueur qui n’est pas l’hôte', async () => {
    const refused = await request(guest.socket, 'room:dev-mode', { enabled: true });
    expect(refused).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  });

  it('donne le rôle d’hôte depuis la manette de l’hôte', async () => {
    const changed = waitFor(consoleSocket, 'room:host-changed');
    const ack = await request(host.socket, 'room:transfer-host', { playerId: guest.playerId });
    expect(ack).toEqual(ok);
    expect((await changed).payload).toEqual({ hostPlayerId: guest.playerId });
  });

  it('exclut un joueur depuis la manette de l’hôte', async () => {
    const left = waitFor(consoleSocket, 'room:player-left');
    expect(await request(host.socket, 'room:kick', { playerId: guest.playerId })).toEqual(ok);
    expect((await left).payload).toEqual({ playerId: guest.playerId, reason: 'kicked' });
  });

  it('n’accepte pas l’exclusion ni le transfert depuis la console', async () => {
    for (const type of ['room:kick', 'room:transfer-host']) {
      const refused = await request(consoleSocket, type, { playerId: guest.playerId });
      expect(refused).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    }
  });
});
