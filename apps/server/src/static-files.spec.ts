import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { IMPORTED_GAME_CSP, createStaticHandler, type StaticRoots } from './static-files.ts';

let root: string;
let server: Server;
let base: string;

async function put(path: string, content: string): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), content);
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'capslock-static-'));
  await put('console/index.html', '<p>console</p>');
  await put('console/assets/app.js', 'console.log("app")');
  await put('sdk-screen/sdk-screen.js', 'export const screen = 1;');
  await put('sdk-screen/sdk-screen.d.ts', 'export declare const screen: 1;');
  await put('sdk-controller/sdk-controller.js', 'export const controller = 1;');
  await put('games/demo/dist/index.html', '<p>demo</p>');
  await put('games/demo/dist/assets/main.js', 'import "/sdk/v1/sdk-screen.js";');
  await put('games/demo/manifest.json', '{}');
  await put('imported/emoji-arc/0.1.0/dist/index.html', '<p>arc</p>');
  await put('imported/emoji-arc/0.1.0/manifest.json', '{}');
  await put('controller/index.html', '<p>manette</p>');
  await put('controller/assets/pad.js', 'console.log("pad")');
  await put('bank/avatar/star-red@2x.webp', 'RIFF');
  await put('secret.txt', 'secret');

  const roots: StaticRoots = {
    console: join(root, 'console'),
    controller: join(root, 'controller'),
    sdk: { screen: join(root, 'sdk-screen'), controller: join(root, 'sdk-controller') },
    games: join(root, 'games'),
    imported: join(root, 'imported'),
    bank: join(root, 'bank'),
  };
  const index = [
    {
      id: 'demo',
      name: { fr: 'Démo', en: 'Demo' },
      players: { min: 1, max: 4 },
      source: 'platform' as const,
    },
  ];
  server = createServer(
    createStaticHandler(
      roots,
      () => index,
      () => ({ status: 'ok', database: 'unavailable' }),
    ),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(root, { recursive: true, force: true });
});

describe('banque d’assets', () => {
  it('sert une image de la banque avec CORS', async () => {
    const res = await fetch(base + '/assets/bank/avatar/star-red@2x.webp');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });

  it.each(['/assets/bank/avatar/absent@1x.webp', '/assets/bank/..%2f..%2fsecret.txt'])(
    'refuse %s',
    async (path) => {
      expect((await fetch(base + path)).status).toBe(404);
    },
  );
});

describe('SDK', () => {
  it.each([
    ['/sdk/v1/sdk-screen.js', 'export const screen = 1;', 'text/javascript; charset=utf-8'],
    ['/sdk/v1/sdk-screen.d.ts', 'export declare const screen: 1;', 'text/plain; charset=utf-8'],
    ['/sdk/v1/sdk-controller.js', 'export const controller = 1;', 'text/javascript; charset=utf-8'],
  ])('sert %s avec CORS', async (path, body, type) => {
    const res = await fetch(base + path);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(type);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(await res.text()).toBe(body);
  });

  it.each([
    '/sdk/v2/sdk-screen.js',
    '/sdk/v1/autre.js',
    '/sdk/v1/sdk-controller.d.ts',
    '/sdk/sdk-screen.js',
  ])('refuse %s', async (path) => {
    const res = await fetch(base + path);
    expect(res.status).toBe(404);
  });
});

describe('jeux', () => {
  it('sert la page du jeu et ses modules avec CORS', async () => {
    const page = await fetch(`${base}/games/demo/`);
    expect(page.status).toBe(200);
    expect(page.headers.get('access-control-allow-origin')).toBe('*');
    expect(await page.text()).toBe('<p>demo</p>');
    const script = await fetch(`${base}/games/demo/assets/main.js`);
    expect(script.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
  });

  it.each([
    '/games/demo/manifest.json',
    '/games/demo/%2e%2e/manifest.json',
    '/games/demo/..%2f..%2f..%2fsecret.txt',
    '/games/inconnu/',
    '/games/Demo/',
    '/games/',
  ])('refuse %s', async (path) => {
    const res = await fetch(base + path);
    expect(res.status).toBe(404);
  });
});

describe('jeux importés', () => {
  it('sert un jeu importé avec une CSP stricte', async () => {
    const page = await fetch(`${base}/imported-games/emoji-arc/0.1.0/`);
    expect(page.status).toBe(200);
    expect(await page.text()).toBe('<p>arc</p>');
    const csp = page.headers.get('content-security-policy');
    expect(csp).toBe(IMPORTED_GAME_CSP);
    expect(csp).toContain("connect-src 'none'");
  });

  it('ne met pas cette CSP sur les jeux de la plateforme', async () => {
    const page = await fetch(`${base}/games/demo/`);
    expect(page.headers.get('content-security-policy')).toBeNull();
  });

  it.each([
    '/imported-games/emoji-arc/',
    '/imported-games/emoji-arc/0.1.0/manifest.json',
    '/imported-games/emoji-arc/0.1.0/..%2f..%2f..%2fsecret.txt',
    '/imported-games/emoji-arc/..%2f0.1.0/index.html',
    '/imported-games/emoji-arc/.import-abc/index.html',
    '/imported-games/demo/0.1.0/',
  ])('refuse %s', async (path) => {
    expect((await fetch(base + path)).status).toBe(404);
  });
});

describe('liste des jeux', () => {
  it('sert /games/index.json en JSON', async () => {
    const res = await fetch(`${base}/games/index.json`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(await res.json()).toEqual([
      {
        id: 'demo',
        name: { fr: 'Démo', en: 'Demo' },
        players: { min: 1, max: 4 },
        source: 'platform',
      },
    ]);
  });
});

describe('console', () => {
  it('sert ses fichiers sans CORS et renvoie sa page pour une route inconnue', async () => {
    const asset = await fetch(`${base}/assets/app.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('access-control-allow-origin')).toBeNull();
    const route = await fetch(`${base}/salon/42`);
    expect(await route.text()).toBe('<p>console</p>');
  });

  it('refuse une adresse illisible ou hors du dossier', async () => {
    expect((await fetch(`${base}/%E0%A4%A`)).status).toBe(400);
    expect((await fetch(`${base}/..%2fsecret.txt`)).status).toBe(404);
  });
});

describe('manette', () => {
  it('sert la page et les fichiers de la manette à /controller/', async () => {
    const page = await fetch(`${base}/controller/?room=12345678`);
    expect(page.status).toBe(200);
    expect(await page.text()).toBe('<p>manette</p>');
    const asset = await fetch(`${base}/controller/assets/pad.js`);
    expect(asset.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(asset.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('renvoie la page de la manette pour une route inconnue', async () => {
    const route = await fetch(`${base}/controller/salon/42`);
    expect(await route.text()).toBe('<p>manette</p>');
  });

  it('ajoute la barre finale à /controller en gardant les paramètres', async () => {
    const res = await fetch(`${base}/controller?room=12345678&sim=2`, { redirect: 'manual' });
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/controller/?room=12345678&sim=2');
  });

  it('refuse une adresse hors du dossier de la manette', async () => {
    expect((await fetch(`${base}/controller/..%2fsecret.txt`)).status).toBe(404);
  });
});

describe('santé du serveur', () => {
  it('sert /health en JSON', async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json; charset=utf-8');
    expect(await res.json()).toEqual({ status: 'ok', database: 'unavailable' });
  });
});
