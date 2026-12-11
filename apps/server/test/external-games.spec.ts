import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Manifest } from '@capslock/protocol';
import type { Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameImporter, type Fetcher } from '../src/import/importer.ts';
import { gameZip } from './fixtures/archive.ts';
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

const REPO = 'https://github.com/org/emoji-arc';
const DOWNLOAD = 'https://github.com/org/emoji-arc/releases/download/v0.1.0/game.zip';
const LOCAL = 'http://localhost:5175/';
const ok = { ok: true, data: {} };

const archive = gameZip();
const fetcher: Fetcher = (url) =>
  Promise.resolve(
    url.endsWith('/releases/latest')
      ? Response.json({
          tag_name: 'v0.1.0',
          assets: [{ name: 'game.zip', size: archive.byteLength, browser_download_url: DOWNLOAD }],
        })
      : new Response(archive),
  );

let server: TestServer;
let consoleSocket: Socket;
let host: JoinedPlayer;
let guest: JoinedPlayer;
let catalog: Map<string, Manifest>;

beforeEach(async () => {
  catalog = new Map([['demo-game', demoManifest()]]);
  const imported = new Set<string>();
  const dir = await mkdtemp(join(tmpdir(), 'capslock-external-'));
  const limits = { maxBytes: 1024 * 1024, maxFiles: 50 };
  const importer = new GameImporter({ dir, limits, catalog, imported, fetcher });
  server = await startServer({ games: catalog, imported, importer });
  let code: string;
  ({ console: consoleSocket, code } = await openRoom(server.port));
  host = await joinRoom(server.port, code, 'Zoé');
  guest = await joinRoom(server.port, code, 'Malo');
});

afterEach(() => server.close());

describe('import d’un jeu extérieur', () => {
  it('importe le jeu depuis la manette de l’hôte et le choisit', async () => {
    const state = waitFor(guest.socket, 'room:state', (p) => p.currentGameId === 'emoji-arc');
    expect(await request(host.socket, 'game:import', { url: REPO })).toEqual({
      ok: true,
      data: { gameId: 'emoji-arc' },
    });
    await state;
    expect(catalog.has('emoji-arc')).toBe(true);
  });

  it('lance le jeu importé avec sa source et son adresse', async () => {
    await request(consoleSocket, 'game:import', { url: REPO });
    const started = waitFor(consoleSocket, 'game:started');
    expect(await request(consoleSocket, 'game:launch')).toEqual(ok);
    expect((await started).payload).toMatchObject({
      gameId: 'emoji-arc',
      source: 'imported',
      url: '/imported-games/emoji-arc/0.1.0/index.html',
    });
  });

  it('refuse l’import à un joueur qui n’est pas l’hôte', async () => {
    expect(await request(guest.socket, 'game:import', { url: REPO })).toMatchObject({
      ok: false,
      error: { code: 'forbidden' },
    });
  });

  it('refuse l’import pendant une partie', async () => {
    await request(consoleSocket, 'game:select', { gameId: 'demo-game' });
    await request(consoleSocket, 'game:launch');
    expect(await request(host.socket, 'game:import', { url: REPO })).toMatchObject({
      ok: false,
      error: { code: 'invalid-state' },
    });
  });

  it('refuse un lien qui n’est pas un dépôt GitHub', async () => {
    const answer = await request(host.socket, 'game:import', { url: 'https://evil.example/x/y' });
    expect(answer).toMatchObject({ ok: false, error: { code: 'invalid-payload' } });
  });
});

describe('jeu local', () => {
  const localManifest = demoManifest({ id: 'jeu-local' });

  it('demande le mode développeur', async () => {
    const answer = await request(consoleSocket, 'game:load-local', {
      url: LOCAL,
      manifest: localManifest,
    });
    expect(answer).toMatchObject({ ok: false, error: { code: 'invalid-state' } });
  });

  describe('en mode développeur', () => {
    beforeEach(async () => {
      expect(await request(consoleSocket, 'room:dev-mode', { enabled: true })).toEqual(ok);
    });

    it('refuse une adresse qui n’est pas locale', async () => {
      const answer = await request(host.socket, 'game:load-local', {
        url: 'http://192.168.1.20:5175/',
      });
      expect(answer).toMatchObject({ ok: false, error: { code: 'invalid-payload' } });
    });

    it('transmet la demande de la manette de l’hôte à la console', async () => {
      const requested = waitFor(consoleSocket, 'game:local-requested');
      expect(
        await request(host.socket, 'game:load-local', { url: 'http://localhost:5175' }),
      ).toEqual(ok);
      expect((await requested).payload).toEqual({ url: LOCAL });
    });

    it('refuse un manifeste envoyé par la manette', async () => {
      const answer = await request(host.socket, 'game:load-local', {
        url: LOCAL,
        manifest: localManifest,
      });
      expect(answer).toMatchObject({ ok: false, error: { code: 'invalid-payload' } });
    });

    it('refuse le jeu local à un joueur qui n’est pas l’hôte', async () => {
      const answer = await request(guest.socket, 'game:load-local', { url: LOCAL });
      expect(answer).toMatchObject({ ok: false, error: { code: 'forbidden' } });
    });

    it('choisit puis lance le jeu local depuis son adresse', async () => {
      const state = waitFor(guest.socket, 'room:state', (p) => p.currentGameId === 'jeu-local');
      expect(
        await request(consoleSocket, 'game:load-local', { url: LOCAL, manifest: localManifest }),
      ).toEqual(ok);
      await state;
      const started = waitFor(consoleSocket, 'game:started');
      expect(await request(host.socket, 'game:launch')).toEqual(ok);
      expect((await started).payload).toMatchObject({
        gameId: 'jeu-local',
        source: 'local',
        url: 'http://localhost:5175/index.html',
      });
      expect(catalog.has('jeu-local')).toBe(false);
    });

    it('retire le jeu local quand le mode développeur s’arrête', async () => {
      await request(consoleSocket, 'game:load-local', { url: LOCAL, manifest: localManifest });
      const state = waitFor(guest.socket, 'room:state', (p) => p.devMode === false);
      await request(consoleSocket, 'room:dev-mode', { enabled: false });
      expect((await state).payload).toMatchObject({ currentGameId: null });
      expect(await request(consoleSocket, 'game:launch')).toMatchObject({ ok: false });
    });
  });
});
