import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSET_DENSITIES, PLAYER_COLOR_COUNT, assetIdSchema } from '@capslock/protocol';
import { describe, expect, it } from 'vitest';
import { ASSETS, COLOR_NAMES, KEY_SLICE, keyContrast, keyText, shapeName } from './index.ts';

const BANK = fileURLToPath(new URL('../bank', import.meta.url));

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : [relative(BANK, join(dir, entry.name)).replaceAll(sep, '/')],
  );
}

describe('banque d’assets', () => {
  it('a un fichier WebP pour chaque densité de chaque asset, et rien d’autre', () => {
    const expected = Object.entries(ASSETS).flatMap(([id, densities]) =>
      densities.map((density) => `${id}@${density}x.webp`),
    );
    expect(files(BANK).sort()).toEqual(expected.sort());
  });

  it('nomme chaque asset avec un identifiant valide', () => {
    for (const id of Object.keys(ASSETS)) expect(assetIdSchema.safeParse(id).success).toBe(true);
  });

  it('a les trois densités, sauf pour les collages du fond', () => {
    for (const [id, densities] of Object.entries(ASSETS)) {
      const expected =
        id.startsWith('background/') && id !== 'background/tile' ? [1, 2] : ASSET_DENSITIES;
      expect(densities, id).toEqual(expected);
    }
  });

  it('a chaque composant dans chaque couleur de joueur', () => {
    for (const color of COLOR_NAMES) {
      for (const id of [
        'key/rest',
        'key/pressed',
        'joystick/stick',
        'choice/chosen',
        'card/face',
      ]) {
        expect(ASSETS[`${id}-${color}`], `${id}-${color}`).toBeDefined();
      }
    }
    expect(ASSETS[`avatar/${shapeName(9)}-${COLOR_NAMES[7]}`]).toBeDefined();
  });

  it('garde un contraste de 4,5:1 pour le texte des touches', () => {
    for (let color = 0; color < PLAYER_COLOR_COUNT; color++) {
      expect(keyContrast(color)).toBeGreaterThanOrEqual(4.5);
      expect(['abyss', 'bone']).toContain(keyText(color));
    }
  });

  it('donne le découpage des touches en pourcentage', () => {
    expect(KEY_SLICE.top + KEY_SLICE.bottom).toBeLessThan(100);
    expect(KEY_SLICE.left + KEY_SLICE.right).toBeLessThan(100);
  });
});
