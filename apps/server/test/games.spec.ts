import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadGames } from '../src/realtime/games.ts';
import { demoManifest } from './fixtures/manifest.ts';

afterEach(() => vi.restoreAllMocks());

async function gamesDir(files: Record<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'capslock-games-'));
  for (const [id, content] of Object.entries(files)) {
    await mkdir(join(dir, id));
    await writeFile(join(dir, id, 'manifest.json'), content);
  }
  return dir;
}

describe('chargement des manifestes', () => {
  it('charge chaque manifeste valide sous son id', async () => {
    const dir = await gamesDir({ 'demo-game': JSON.stringify(demoManifest()) });
    const games = await loadGames(dir);
    expect([...games.keys()]).toEqual(['demo-game']);
  });

  it('ignore et signale un manifeste invalide, illisible ou mal nommé', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const dir = await gamesDir({
      'demo-game': JSON.stringify(demoManifest()),
      invalide: JSON.stringify({ ...demoManifest({ id: 'invalide' }), controllerComponents: [] }),
      illisible: '{ pas du json',
      'autre-nom': JSON.stringify(demoManifest()),
    });
    const games = await loadGames(dir);
    expect([...games.keys()]).toEqual(['demo-game']);
    expect(warn).toHaveBeenCalledTimes(3);
    expect(warn.mock.calls.map((call) => String(call[0])).join('\n')).toMatch(/invalide.*\n?.*/);
  });

  it('rend un catalogue vide sans dossier games', async () => {
    expect((await loadGames(join(tmpdir(), 'capslock-absent-xyz'))).size).toBe(0);
  });
});
