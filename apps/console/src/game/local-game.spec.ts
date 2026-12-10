import { describe, expect, it } from 'vitest';
import { readLocalManifest } from './local-game';

const manifest = {
  id: 'jeu-local',
  name: { fr: 'Jeu local', en: 'Local game' },
  version: '0.1.0',
  protocol: 1,
  description: { fr: 'Un jeu.', en: 'A game.' },
  players: { min: 1, max: 8 },
  durationMinutes: { min: 1, max: 5 },
  category: 'test',
  entry: 'index.html',
  controllerComponents: ['button'],
  accessibility: {
    colorblindModes: false,
    textSize: false,
    slowMode: false,
    soundCaptions: false,
    noFlashing: true,
    noVibration: true,
    playableWithoutSight: false,
  },
  credits: 'CREDITS.md',
};

describe('manifeste d’un jeu local', () => {
  it('lit manifest.json à la racine de l’adresse locale', async () => {
    const asked: string[] = [];
    const result = await readLocalManifest('http://localhost:5175', (url) => {
      asked.push(url);
      return Promise.resolve(Response.json(manifest));
    });
    expect(asked).toEqual(['http://localhost:5175/manifest.json']);
    expect(result).toMatchObject({
      ok: true,
      url: 'http://localhost:5175/',
      manifest: { id: 'jeu-local' },
    });
  });

  it('refuse une adresse qui n’est pas locale, sans requête', async () => {
    const result = await readLocalManifest('http://192.168.1.20:5175', () => {
      throw new Error('Aucune requête attendue.');
    });
    expect(result.ok).toBe(false);
  });

  it('signale un serveur injoignable, un manifeste absent ou invalide', async () => {
    const down = await readLocalManifest('http://localhost:5175', () =>
      Promise.reject(new Error()),
    );
    expect(down).toMatchObject({ ok: false, message: expect.stringMatching(/injoignable/) });
    const missing = await readLocalManifest('http://localhost:5175', () =>
      Promise.resolve(new Response('', { status: 404 })),
    );
    expect(missing).toMatchObject({ ok: false, message: expect.stringMatching(/introuvable/) });
    const invalid = await readLocalManifest('http://localhost:5175', () =>
      Promise.resolve(Response.json({ ...manifest, controllerComponents: [] })),
    );
    expect(invalid).toMatchObject({
      ok: false,
      message: expect.stringMatching(/Manifeste invalide/),
    });
  });
});
