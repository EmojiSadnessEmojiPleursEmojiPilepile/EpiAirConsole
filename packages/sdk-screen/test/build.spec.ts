import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const packages = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);
const tsdown = join(dirname(require.resolve('tsdown/package.json')), 'dist', 'run.mjs');

const dist = (name: string, file: string) => join(packages, name, 'dist', file);

beforeAll(() => {
  for (const name of ['sdk-screen', 'sdk-controller']) {
    execFileSync(process.execPath, [tsdown], { cwd: join(packages, name), stdio: 'pipe' });
  }
}, 120_000);

describe('build du SDK', () => {
  it.each(['sdk-screen', 'sdk-controller'])(
    '%s.js est un module ES autonome, avec ses types',
    async (name) => {
      const code = await readFile(dist(name, `${name}.js`), 'utf8');
      const types = await readFile(dist(name, `${name}.d.ts`), 'utf8');
      // Le protocole et Zod sont inclus : aucun import ne reste dans le module.
      expect(code).not.toMatch(/^import\s/m);
      expect(types).not.toContain('@capslock/protocol');
      expect(types).toContain('Layout');
    },
  );

  it('les deux modules ont le même numéro de version', async () => {
    const screen = await import(pathToFileURL(dist('sdk-screen', 'sdk-screen.js')).href);
    const controller = await import(
      pathToFileURL(dist('sdk-controller', 'sdk-controller.js')).href
    );
    expect(screen.SDK_VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(controller.SDK_VERSION).toBe(screen.SDK_VERSION);
    expect(typeof screen.connect).toBe('function');
    expect(typeof controller.layout).toBe('function');
  });
});
