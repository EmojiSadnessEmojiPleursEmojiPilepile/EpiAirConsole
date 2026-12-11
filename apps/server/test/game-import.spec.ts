import { strToU8 } from 'fflate';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Manifest } from '@capslock/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameImporter, type Fetcher } from '../src/import/importer.ts';
import { gameZip } from './fixtures/archive.ts';
import { demoManifest } from './fixtures/manifest.ts';

const REPO = 'https://github.com/org/emoji-arc';
const RELEASE = 'https://api.github.com/repos/org/emoji-arc/releases/latest';
const DOWNLOAD = 'https://github.com/org/emoji-arc/releases/download/v0.1.0/game.zip';
const limits = { maxBytes: 1024 * 1024, maxFiles: 50 };

afterEach(() => vi.restoreAllMocks());

function release(assets: { name: string; size: number; browser_download_url: string }[]) {
  return Response.json({ tag_name: 'v0.1.0', assets });
}

function github(
  archive: Uint8Array<ArrayBuffer>,
  overrides: Partial<Record<string, () => Response>> = {},
) {
  const calls: string[] = [];
  const fetcher: Fetcher = (url) => {
    calls.push(url);
    const custom = overrides[url];
    if (custom) return Promise.resolve(custom());
    if (url === RELEASE) {
      return Promise.resolve(
        release([{ name: 'game.zip', size: archive.byteLength, browser_download_url: DOWNLOAD }]),
      );
    }
    if (url === DOWNLOAD) return Promise.resolve(new Response(archive));
    return Promise.resolve(new Response('', { status: 404 }));
  };
  return { fetcher, calls };
}

async function setup(fetcher: Fetcher, platform: Manifest[] = []) {
  const dir = await mkdtemp(join(tmpdir(), 'capslock-import-'));
  const catalog = new Map(platform.map((manifest) => [manifest.id, manifest]));
  const imported = new Set<string>();
  const importer = new GameImporter({ dir, limits, catalog, imported, fetcher });
  return { dir, catalog, imported, importer };
}

describe('import d’un jeu depuis une release GitHub', () => {
  it('télécharge, vérifie, stocke et ajoute le jeu au catalogue', async () => {
    const { fetcher, calls } = github(gameZip());
    const { dir, catalog, imported, importer } = await setup(fetcher);
    const result = await importer.import(REPO);
    expect(result).toMatchObject({ ok: true, value: { id: 'emoji-arc' } });
    expect(calls).toEqual([RELEASE, DOWNLOAD]);
    expect(catalog.has('emoji-arc')).toBe(true);
    expect(imported.has('emoji-arc')).toBe(true);
    expect(await readFile(join(dir, 'emoji-arc/0.1.0/dist/index.html'), 'utf8')).toBe('<p>arc</p>');
    expect(await readFile(join(dir, 'emoji-arc/current'), 'utf8')).toBe('0.1.0');
    expect(await readdir(dir)).toEqual(['emoji-arc']);
  });

  it('retrouve les jeux importés après un redémarrage', async () => {
    const { fetcher } = github(gameZip());
    const { dir, importer } = await setup(fetcher);
    await importer.import(REPO);
    const catalog = new Map<string, Manifest>();
    const imported = new Set<string>();
    const restarted = new GameImporter({ dir, limits, catalog, imported, fetcher });
    expect(await restarted.load()).toBe(1);
    expect(imported).toEqual(new Set(['emoji-arc']));
  });

  it('ajoute une nouvelle version sans effacer ni réécrire les anciennes', async () => {
    let archive = gameZip();
    const fetcher: Fetcher = (url) =>
      Promise.resolve(
        url === RELEASE
          ? release([
              { name: 'game.zip', size: archive.byteLength, browser_download_url: DOWNLOAD },
            ])
          : new Response(archive),
      );
    const { dir, catalog, importer } = await setup(fetcher);
    await importer.import(REPO);
    archive = gameZip({ dist: { 'index.html': strToU8('<p>autre</p>') } });
    expect((await importer.import(REPO)).ok).toBe(true);
    expect(await readFile(join(dir, 'emoji-arc/0.1.0/dist/index.html'), 'utf8')).toBe('<p>arc</p>');
    archive = gameZip({}, { version: '0.2.0' });
    expect((await importer.import(REPO)).ok).toBe(true);
    expect(catalog.get('emoji-arc')?.version).toBe('0.2.0');
    expect((await readdir(join(dir, 'emoji-arc'))).sort()).toEqual(['0.1.0', '0.2.0', 'current']);
  });

  it('ignore au démarrage un jeu sans version courante lisible', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { fetcher } = github(gameZip());
    const { dir, importer } = await setup(fetcher);
    await importer.import(REPO);
    await writeFile(join(dir, 'emoji-arc/current'), '../../secret');
    const restarted = new GameImporter({
      dir,
      limits,
      catalog: new Map(),
      imported: new Set(),
      fetcher,
    });
    expect(await restarted.load()).toBe(0);
  });

  it('refuse un dépôt sans release', async () => {
    const { fetcher } = github(gameZip(), { [RELEASE]: () => new Response('', { status: 404 }) });
    const { importer, catalog } = await setup(fetcher);
    expect(await importer.import(REPO)).toMatchObject({
      ok: false,
      error: { code: 'import-failed', message: 'Dépôt introuvable ou sans release publiée.' },
    });
    expect(catalog.size).toBe(0);
  });

  it('refuse une release sans game.zip', async () => {
    const { fetcher } = github(gameZip(), {
      [RELEASE]: () => release([{ name: 'source.zip', size: 10, browser_download_url: DOWNLOAD }]),
    });
    const { importer } = await setup(fetcher);
    const result = await importer.import(REPO);
    expect(result.ok || result.error.message).toMatch(/n'a pas d'archive game.zip/);
  });

  it('refuse une archive annoncée ou reçue trop grande', async () => {
    const big = new Uint8Array(limits.maxBytes + 1);
    const announced = github(gameZip(), {
      [RELEASE]: () =>
        release([{ name: 'game.zip', size: big.byteLength, browser_download_url: DOWNLOAD }]),
    });
    expect((await (await setup(announced.fetcher)).importer.import(REPO)).ok).toBe(false);
    expect(announced.calls).toEqual([RELEASE]);

    const received = github(big, {
      [RELEASE]: () => release([{ name: 'game.zip', size: 10, browser_download_url: DOWNLOAD }]),
    });
    const result = await (await setup(received.fetcher)).importer.import(REPO);
    expect(result.ok || result.error.message).toBe('Archive trop grande.');
  });

  it('refuse une adresse de téléchargement hors de GitHub', async () => {
    const { fetcher, calls } = github(gameZip(), {
      [RELEASE]: () =>
        release([
          { name: 'game.zip', size: 10, browser_download_url: 'https://evil.example/g.zip' },
        ]),
    });
    expect((await (await setup(fetcher)).importer.import(REPO)).ok).toBe(false);
    expect(calls).toEqual([RELEASE]);
  });

  it('refuse une archive invalide sans rien écrire', async () => {
    const { fetcher } = github(gameZip({}, { controllerComponents: [] }));
    const { dir, importer, catalog } = await setup(fetcher);
    expect((await importer.import(REPO)).ok).toBe(false);
    expect(catalog.size).toBe(0);
    expect(await readdir(dir)).toEqual([]);
  });

  it('refuse l’id d’un jeu de la plateforme', async () => {
    const { fetcher } = github(gameZip());
    const { importer } = await setup(fetcher, [demoManifest({ id: 'emoji-arc' })]);
    const result = await importer.import(REPO);
    expect(result.ok || result.error.message).toMatch(/déjà pris/);
  });

  it('accepte deux imports en même temps', async () => {
    const { fetcher } = github(gameZip());
    const { importer } = await setup(fetcher);
    const results = await Promise.all([importer.import(REPO), importer.import(REPO)]);
    expect(results.map((result) => result.ok)).toEqual([true, true]);
  });

  it('signale une panne de GitHub sans planter', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { importer } = await setup(() => Promise.reject(new Error('réseau coupé')));
    expect(await importer.import(REPO)).toMatchObject({
      ok: false,
      error: { code: 'import-failed' },
    });
  });
});
