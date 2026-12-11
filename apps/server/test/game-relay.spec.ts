import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  joinRoom,
  openRoom,
  record,
  request,
  settle,
  startServer,
  waitFor,
  connectClient,
  type JoinedPlayer,
  type TestServer,
} from './helpers.ts';
import { buttonLayout, demoManifest } from './fixtures/manifest.ts';
import type { Socket } from 'socket.io-client';

let server: TestServer;
let consoleSocket: Socket;
let code: string;
let host: JoinedPlayer;
let guest: JoinedPlayer;

const accessibility = {
  colorblindMode: 'none',
  textSize: 'normal',
  slowMode: false,
  soundCaptions: false,
  noFlashing: false,
  noVibration: false,
  gestureButtons: false,
};

beforeEach(async () => {
  server = await startServer({ games: new Map([['demo-game', demoManifest()]]) });
  ({ console: consoleSocket, code } = await openRoom(server.port));
  host = await joinRoom(server.port, code, 'Zoé');
  guest = await joinRoom(server.port, code, 'Malo');
});

afterEach(() => server.close());

async function launch(): Promise<void> {
  expect(await request(host.socket, 'game:select', { gameId: 'demo-game' })).toMatchObject({
    ok: true,
  });
  expect(await request(host.socket, 'game:launch')).toMatchObject({ ok: true });
}

async function showLayout(target: 'all' | string[] = 'all'): Promise<void> {
  const ack = await request(consoleSocket, 'game:set-controller', { target, layout: buttonLayout });
  expect(ack).toEqual({ ok: true, data: {} });
}

describe('choix et lancement', () => {
  it('refuse un jeu inconnu et un lancement sans jeu', async () => {
    const unknown = await request(host.socket, 'game:select', { gameId: 'absent' });
    expect(unknown).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
    const early = await request(consoleSocket, 'game:launch');
    expect(early).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  it('envoie game:started à tous et passe le salon en partie', async () => {
    const started = waitFor(guest.socket, 'game:started');
    const state = waitFor(consoleSocket, 'room:state', (p) => p.state === 'in-game');
    await launch();
    expect((await started).payload).toEqual({
      gameId: 'demo-game',
      matchId: expect.any(String),
      source: 'platform',
      url: '/games/demo-game/index.html',
    });
    expect(await state).toMatchObject({
      payload: { state: 'in-game', currentGameId: 'demo-game', paused: false },
    });
  });

  it('laisse aussi la console choisir et lancer', async () => {
    expect(await request(consoleSocket, 'game:select', { gameId: 'demo-game' })).toMatchObject({
      ok: true,
    });
    expect(await request(consoleSocket, 'game:launch')).toMatchObject({ ok: true });
  });
});

describe('dispositions de manette', () => {
  it('refuse un composant absent de controllerComponents', async () => {
    await launch();
    const layout = {
      ...buttonLayout,
      components: [{ id: 'aim', kind: 'joystick', label: { fr: 'a', en: 'a' } }],
      landscape: { columns: 1, rows: 1, positions: { aim: { x: 0, y: 0 } } },
    };
    const ack = await request(consoleSocket, 'game:set-controller', { target: 'all', layout });
    expect(ack).toMatchObject({ ok: false, error: { code: 'invalid-payload' } });
  });

  it('refuse un composant qui sort de la grille', async () => {
    await launch();
    const layout = {
      ...buttonLayout,
      landscape: { columns: 2, rows: 1, positions: { jump: { x: 0, y: 0 }, hand: { x: 2, y: 0 } } },
    };
    const ack = await request(consoleSocket, 'game:set-controller', { target: 'all', layout });
    expect(ack).toMatchObject({
      ok: false,
      error: {
        code: 'invalid-payload',
        message: expect.stringContaining('hand sort de la grille'),
      },
    });
  });

  it('envoie controller:layout aux seuls joueurs ciblés', async () => {
    await launch();
    const seenByGuest = record(guest.socket);
    const layout = waitFor(host.socket, 'controller:layout');
    await showLayout([host.playerId]);
    expect((await layout).payload).toMatchObject({ layout: { id: 'jeu' } });
    await settle();
    expect(seenByGuest.map((m) => m.type)).not.toContain('controller:layout');
  });

  it('renvoie la disposition au joueur qui reprend sa session', async () => {
    await launch();
    await showLayout();
    guest.socket.disconnect();
    const socket = await connectClient(server.port, '/controller');
    const layout = waitFor(socket, 'controller:layout');
    await request(socket, 'room:resume', { code, sessionToken: guest.sessionToken });
    expect((await layout).payload).toMatchObject({ layout: { id: 'jeu' } });
  });
});

describe('relais des messages', () => {
  it('transforme controller:input en game:input avec l’horodatage serveur', async () => {
    await launch();
    await showLayout();
    const input = waitFor(consoleSocket, 'game:input');
    const before = Date.now();
    await request(guest.socket, 'controller:input', { c: 'jump', k: 'down' });
    const { payload } = await input;
    expect(payload).toMatchObject({ playerId: guest.playerId, c: 'jump', k: 'down' });
    expect(payload.t).toBeGreaterThanOrEqual(before);
  });

  it('n’envoie un message privé qu’à son destinataire', async () => {
    await launch();
    await showLayout();
    const seenByHost = record(host.socket);
    const seenByConsole = record(consoleSocket);
    const received = waitFor(guest.socket, 'controller:private');
    const value = [{ id: 'carte-1', text: 'As de pique' }];
    const ack = await request(consoleSocket, 'game:private', {
      playerId: guest.playerId,
      component: 'hand',
      value,
    });
    expect(ack).toEqual({ ok: true, data: {} });
    expect((await received).payload).toEqual({ component: 'hand', value });
    await settle();
    expect(JSON.stringify([...seenByHost, ...seenByConsole])).not.toContain('As de pique');
  });

  it('envoie la vibration au seul joueur ciblé, sauf avec l’option sans vibration', async () => {
    const options = waitFor(consoleSocket, 'room:accessibility');
    await request(guest.socket, 'player:accessibility', {
      options: { ...accessibility, noVibration: true },
    });
    expect((await options).payload).toMatchObject({
      playerId: guest.playerId,
      options: { noVibration: true },
    });

    const seenByGuest = record(guest.socket);
    const haptics = waitFor(host.socket, 'controller:haptics');
    for (const player of [host, guest]) {
      const ack = await request(consoleSocket, 'game:haptics', {
        playerId: player.playerId,
        pattern: [100, 50, 100],
      });
      expect(ack).toEqual({ ok: true, data: {} });
    }
    expect((await haptics).payload).toEqual({ pattern: [100, 50, 100] });
    await settle();
    expect(seenByGuest.map((m) => m.type)).not.toContain('controller:haptics');
  });
});

describe('tours, pause et fin', () => {
  it('refuse l’entrée d’un joueur hors de son tour', async () => {
    await launch();
    await showLayout();
    expect(await request(consoleSocket, 'game:turn', { playerId: host.playerId })).toEqual({
      ok: true,
      data: {},
    });
    const refused = await request(guest.socket, 'controller:input', { c: 'jump', k: 'down' });
    expect(refused).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
    const accepted = await request(host.socket, 'controller:input', { c: 'jump', k: 'down' });
    expect(accepted).toEqual({ ok: true, data: {} });
  });

  it('diffuse la pause et la reprise dans room:state', async () => {
    await launch();
    const paused = waitFor(guest.socket, 'room:state', (p) => p.paused === true);
    expect(await request(host.socket, 'game:pause')).toEqual({ ok: true, data: {} });
    expect((await paused).payload).toMatchObject({ paused: true });
    const again = await request(consoleSocket, 'game:pause');
    expect(again).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
    const resumed = waitFor(guest.socket, 'room:state', (p) => p.paused === false);
    expect(await request(consoleSocket, 'game:resume')).toEqual({ ok: true, data: {} });
    expect((await resumed).payload).toMatchObject({ paused: false });
  });

  it('passe aux résultats à la fin et refuse ensuite les entrées', async () => {
    await launch();
    await showLayout();
    const results = waitFor(host.socket, 'room:state', (p) => p.state === 'results');
    const ack = await request(consoleSocket, 'game:end', {
      results: [{ playerId: host.playerId, score: 12, rank: 1 }],
    });
    expect(ack).toEqual({ ok: true, data: {} });
    expect((await results).payload).toMatchObject({ state: 'results' });
    const late = await request(guest.socket, 'controller:input', { c: 'jump', k: 'down' });
    expect(late).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  it('revient au salon quand le jeu plante', async () => {
    await launch();
    const lobby = waitFor(host.socket, 'room:state', (p) => p.state === 'lobby');
    const ack = await request(consoleSocket, 'game:crashed', { reason: 'Erreur de test' });
    expect(ack).toEqual({ ok: true, data: {} });
    expect((await lobby).payload).toMatchObject({ state: 'lobby', currentGameId: 'demo-game' });
  });

  it('accepte un succès et répond au ping', async () => {
    const ack = await request(consoleSocket, 'game:achievement', {
      playerId: host.playerId,
      achievementId: 'premier-saut',
    });
    expect(ack).toEqual({ ok: true, data: {} });
    const pong = waitFor(guest.socket, 'net:pong');
    guest.socket.emit('message', { v: 1, type: 'net:ping', payload: { clientTime: 1 } });
    expect((await pong).payload).toMatchObject({ clientTime: 1 });
  });
});

describe('mesure de la latence', () => {
  // net:ping n'a pas d'accusé : le net:pong confirme son traitement.
  async function ping(rtt?: number): Promise<void> {
    const pong = waitFor(guest.socket, 'net:pong');
    const payload = rtt === undefined ? { clientTime: 1 } : { clientTime: 1, rtt };
    guest.socket.emit('message', { v: 1, type: 'net:ping', payload });
    await pong;
  }

  it('ne transmet pas l’aller-retour d’une manette hors du mode développeur', async () => {
    const seen = record(consoleSocket);
    await ping(12);
    await settle();
    expect(seen.map((m) => m.type)).not.toContain('net:latency');
  });

  it('transmet à la console l’aller-retour et le temps de traitement en mode développeur', async () => {
    await request(consoleSocket, 'room:dev-mode', { enabled: true });
    let latency = waitFor(consoleSocket, 'net:latency');
    await ping(12);
    expect((await latency).payload).toEqual({ playerId: guest.playerId, rtt: 12, serverMs: 0 });

    await launch();
    await showLayout();
    await request(guest.socket, 'controller:input', { c: 'jump', k: 'down' });
    latency = waitFor(consoleSocket, 'net:latency');
    await ping(8);
    const { payload } = await latency;
    expect(payload).toMatchObject({ playerId: guest.playerId, rtt: 8 });
    expect(payload.serverMs).toBeGreaterThanOrEqual(0);
    expect(payload.serverMs).toBeLessThan(50);
  });

  it('ne transmet rien sans aller-retour mesuré', async () => {
    await request(consoleSocket, 'room:dev-mode', { enabled: true });
    const seen = record(consoleSocket);
    await ping();
    await settle();
    expect(seen.map((m) => m.type)).not.toContain('net:latency');
  });
});

describe('états des composants', () => {
  async function setState(target: 'all' | string[], state: string, component = 'jump') {
    return request(consoleSocket, 'game:component-state', { target, component, state });
  }

  it('grise un composant sans renvoyer la manette, puis refuse ses entrées', async () => {
    await launch();
    await showLayout();
    await settle();
    const seenByGuest = record(guest.socket);
    const received = waitFor(guest.socket, 'controller:component-state');
    expect(await setState([guest.playerId], 'disabled')).toEqual({ ok: true, data: {} });
    expect((await received).payload).toEqual({ component: 'jump', state: 'disabled' });
    expect(seenByGuest.map((m) => m.type)).not.toContain('controller:layout');

    const refused = await request(guest.socket, 'controller:input', { c: 'jump', k: 'down' });
    expect(refused).toMatchObject({
      ok: false,
      error: { code: 'invalid-payload', message: 'jump est grisé.' },
    });
    const other = await request(host.socket, 'controller:input', { c: 'jump', k: 'down' });
    expect(other).toMatchObject({ ok: true });

    await setState([guest.playerId], 'normal');
    const again = await request(guest.socket, 'controller:input', { c: 'jump', k: 'down' });
    expect(again).toMatchObject({ ok: true });
  });

  it('garde l’état pour le joueur qui reprend sa session', async () => {
    await launch();
    await showLayout();
    await setState('all', 'highlighted');
    guest.socket.disconnect();
    const socket = await connectClient(server.port, '/controller');
    const layout = waitFor(socket, 'controller:layout');
    await request(socket, 'room:resume', { code, sessionToken: guest.sessionToken });
    expect((await layout).payload).toMatchObject({
      layout: { components: [{ id: 'jump', state: 'highlighted' }, { id: 'hand' }] },
    });
  });

  it('refuse un composant absent ou une manette pas encore affichée', async () => {
    await launch();
    expect(await setState('all', 'disabled')).toMatchObject({
      ok: false,
      error: { code: 'invalid-state' },
    });
    await showLayout();
    expect(await setState('all', 'disabled', 'ghost')).toMatchObject({
      ok: false,
      error: { code: 'invalid-state', message: 'Composant absent de la manette : ghost.' },
    });
  });
});
