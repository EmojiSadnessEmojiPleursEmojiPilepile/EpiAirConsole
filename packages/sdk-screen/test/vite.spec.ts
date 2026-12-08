import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SDK_IMPORT, gameConfig } from '../vite.ts';

let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'capslock-game-'));
  await writeFile(join(root, 'index.html'), '<script type="module" src="./main.ts"></script>');
  await writeFile(
    join(root, 'main.ts'),
    "import { connect } from '/sdk/v1/sdk-screen.js';\nvoid connect();\n",
  );
});

afterAll(() => rm(root, { recursive: true, force: true }));

describe('configuration Vite des jeux', () => {
  it('garde les imports /sdk/ externes', () => {
    expect(SDK_IMPORT.test('/sdk/v1/sdk-screen.js')).toBe(true);
    expect(SDK_IMPORT.test('./sdk/x.js')).toBe(false);
  });

  it('garde les options du jeu', () => {
    const config = gameConfig({ build: { outDir: 'out', rolldownOptions: { treeshake: false } } });
    expect(config).toMatchObject({
      base: './',
      build: { outDir: 'out', rolldownOptions: { treeshake: false, external: [SDK_IMPORT] } },
    });
  });

  it('le build du jeu importe le SDK par son adresse', async () => {
    await build({ ...gameConfig(), root, configFile: false, logLevel: 'silent' });
    const assets = join(root, 'dist', 'assets');
    const [script] = (await readdir(assets)).filter((file) => file.endsWith('.js'));
    const code = await readFile(join(assets, script!), 'utf8');
    expect(code).toContain('/sdk/v1/sdk-screen.js');
    expect(code).not.toContain('function connect');
    const page = await readFile(join(root, 'dist', 'index.html'), 'utf8');
    expect(page).toContain('src="./assets/');
  }, 60_000);
});
