import type { Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CHAT_LIMIT } from '../src/realtime/rate-limit.ts';
import { MASK } from '../src/realtime/text-filter.ts';
import { demoManifest } from './fixtures/manifest.ts';
import {
  joinRoom,
  openRoom,
  record,
  request,
  settle,
  startServer,
  waitFor,
  type JoinedPlayer,
  type TestServer,
} from './helpers.ts';

// Lobby (issue #120) : chat, couleur et avatar, propositions de jeux.
let server: TestServer;
let consoleSocket: Socket;
let host: JoinedPlayer;
let guest: JoinedPlayer;

beforeEach(async () => {
  server = await startServer({ games: new Map([['demo-game', demoManifest()]]) });
  let code: string;
  ({ console: consoleSocket, code } = await openRoom(server.port));
  host = await joinRoom(server.port, code, 'Zoé');
  guest = await joinRoom(server.port, code, 'Malo');
});

afterEach(() => server.close());

const ok = { ok: true, data: {} };

async function startMatch(): Promise<void> {
  expect(await request(consoleSocket, 'game:select', { gameId: 'demo-game' })).toEqual(ok);
  expect(await request(consoleSocket, 'game:launch')).toEqual(ok);
}

describe('chat du salon', () => {
  it('diffuse le message filtré à la console et aux manettes', async () => {
    const onConsole = waitFor(consoleSocket, 'chat:message');
    const onGuest = waitFor(guest.socket, 'chat:message');
    expect(await request(host.socket, 'chat:send', { text: '  fuck ce jeu  ' })).toEqual(ok);
    const expected = { playerId: host.playerId, text: `${MASK} ce jeu` };
    expect((await onConsole).payload).toMatchObject(expected);
    expect((await onGuest).payload).toMatchObject(expected);
  });

  it('refuse un message sans texte visible', async () => {
    const ack = await request(host.socket, 'chat:send', { text: '​' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-payload' } });
  });

  it('refuse le chat pendant une partie', async () => {
    await startMatch();
    const ack = await request(host.socket, 'chat:send', { text: 'Salut' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  it('limite le nombre de messages par joueur', async () => {
    for (let i = 0; i < CHAT_LIMIT; i++) {
      expect(await request(host.socket, 'chat:send', { text: `Message ${i}` })).toEqual(ok);
    }
    const blocked = await request(host.socket, 'chat:send', { text: 'Un de trop' });
    expect(blocked).toMatchObject({ ok: false, error: { code: 'rate-limited' } });
    expect(await request(guest.socket, 'chat:send', { text: 'Moi aussi' })).toEqual(ok);
  });

  it('refuse le chat depuis la console', async () => {
    const ack = await request(consoleSocket, 'chat:send', { text: 'Salut' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  });
});

describe('couleur et avatar', () => {
  it('change la couleur et la forme, puis envoie l’état', async () => {
    const state = waitFor(consoleSocket, 'room:state', (p) =>
      (p.players as { playerId: string; color: number }[]).some(
        (player) => player.playerId === guest.playerId && player.color === 5,
      ),
    );
    expect(await request(guest.socket, 'player:profile', { color: 5, shape: 7 })).toEqual(ok);
    const players = (await state).payload.players as { playerId: string; shape: number }[];
    expect(players.find((p) => p.playerId === guest.playerId)).toMatchObject({ shape: 7 });
  });

  it('refuse une couleur ou une forme déjà prise', async () => {
    // Couleur 0 et forme 0 : celles du premier joueur.
    const color = await request(guest.socket, 'player:profile', { color: 0 });
    expect(color).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
    const shape = await request(guest.socket, 'player:profile', { shape: 0 });
    expect(shape).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  it('garde sa propre couleur sans erreur', async () => {
    expect(await request(host.socket, 'player:profile', { color: 0 })).toEqual(ok);
  });

  it('refuse le changement pendant une partie', async () => {
    await startMatch();
    const ack = await request(guest.socket, 'player:profile', { color: 6 });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });
});

describe('propositions de jeux', () => {
  const proposalsOf = (state: { payload: Record<string, unknown> }) => state.payload.proposals;

  it('ajoute puis retire la proposition d’un joueur', async () => {
    const added = waitFor(
      consoleSocket,
      'room:state',
      (p) => (p.proposals as unknown[]).length === 1,
    );
    expect(await request(guest.socket, 'game:propose', { gameId: 'demo-game' })).toEqual(ok);
    expect(proposalsOf(await added)).toEqual([{ playerId: guest.playerId, gameId: 'demo-game' }]);

    const removed = waitFor(
      consoleSocket,
      'room:state',
      (p) => (p.proposals as unknown[]).length === 0,
    );
    expect(await request(guest.socket, 'game:propose', { gameId: null })).toEqual(ok);
    expect(proposalsOf(await removed)).toEqual([]);
  });

  it('refuse un jeu inconnu', async () => {
    const ack = await request(guest.socket, 'game:propose', { gameId: 'no-game' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  it('vide les propositions au lancement de la partie', async () => {
    await request(guest.socket, 'game:propose', { gameId: 'demo-game' });
    const messages = record(consoleSocket);
    await startMatch();
    await settle();
    const last = messages.filter((m) => m.type === 'room:state').at(-1)!;
    expect(last.payload).toMatchObject({ state: 'in-game', proposals: [] });
  });

  it('retire la proposition d’un joueur qui quitte le salon', async () => {
    await request(guest.socket, 'game:propose', { gameId: 'demo-game' });
    const state = waitFor(
      consoleSocket,
      'room:state',
      (p) => (p.players as unknown[]).length === 1,
    );
    await request(guest.socket, 'room:leave');
    expect(proposalsOf(await state)).toEqual([]);
  });

  it('laisse l’hôte lancer le jeu sans passer par la console', async () => {
    expect(await request(host.socket, 'game:select', { gameId: 'demo-game' })).toEqual(ok);
    const started = waitFor(guest.socket, 'game:started');
    expect(await request(host.socket, 'game:launch')).toEqual(ok);
    expect((await started).payload).toMatchObject({ gameId: 'demo-game' });
  });
});
