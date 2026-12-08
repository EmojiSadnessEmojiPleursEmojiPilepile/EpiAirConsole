import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createStaticHandler, type StaticRoots } from './static-files.ts';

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
  await put('secret.txt', 'secret');

  const roots: StaticRoots = {
    console: join(root, 'console'),
    sdk: { screen: join(root, 'sdk-screen'), controller: join(root, 'sdk-controller') },
    games: join(root, 'games'),
  };
  server = createServer(createStaticHandler(roots));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(root, { recursive: true, force: true });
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
