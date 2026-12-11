import { describe, expect, it } from 'vitest';
import { gameIndexSchema, manifestSchema, toGameIndex } from './manifest.ts';

const manifest = {
  id: 'demo-game',
  name: { fr: 'Jeu de démonstration', en: 'Demo game' },
  version: '0.1.0',
  protocol: 1,
  description: { fr: 'Un jeu court.', en: 'A short game.' },
  players: { min: 2, max: 8 },
  durationMinutes: { min: 5, max: 12 },
  category: 'real-time-action',
  entry: 'index.html',
  controllerComponents: ['dpad', 'touchpad', 'button'],
  accessibility: {
    colorblindModes: true,
    textSize: true,
    slowMode: true,
    soundCaptions: true,
    noFlashing: true,
    noVibration: true,
    playableWithoutSight: false,
  },
  achievements: [],
  credits: 'CREDITS.md',
};

describe('manifeste d’un jeu', () => {
  it('accepte le manifeste de la documentation', () => {
    expect(manifestSchema.safeParse(manifest).success).toBe(true);
  });

  it('donne une liste de succès vide par défaut', () => {
    const { achievements, ...rest } = manifest;
    expect(achievements).toEqual([]);
    expect(manifestSchema.parse(rest).achievements).toEqual([]);
  });

  it.each(['protocol', 'controllerComponents', 'credits'])('refuse un manifeste sans %s', (key) => {
    const incomplete: Record<string, unknown> = { ...manifest };
    delete incomplete[key];
    expect(manifestSchema.safeParse(incomplete).success).toBe(false);
  });

  it.each([
    ['plus de 8 joueurs', { players: { min: 2, max: 9 } }],
    ['min plus grand que max', { durationMinutes: { min: 10, max: 5 } }],
    ['composant inconnu', { controllerComponents: ['lever'] }],
    ['composant en double', { controllerComponents: ['button', 'button'] }],
    ['aucun composant', { controllerComponents: [] }],
    ['version non semver', { version: '1.0' }],
    ['entrée hors du dossier', { entry: '../index.html' }],
    ['entrée absolue', { entry: '/index.html' }],
    ['entrée qui n’est pas une page', { entry: 'main.js' }],
    ['crédits sous forme d’adresse', { credits: 'https://example.com/credits' }],
    ['option d’accessibilité manquante', { accessibility: { textSize: true } }],
    ['champ inconnu', { price: 5 }],
  ])('refuse un manifeste avec %s', (_, change) => {
    expect(manifestSchema.safeParse({ ...manifest, ...change }).success).toBe(false);
  });

  it('refuse deux succès avec le même id', () => {
    const achievement = {
      id: 'first-win',
      name: { fr: 'Première victoire', en: 'First win' },
      description: { fr: 'Gagne une partie.', en: 'Win a match.' },
    };
    const result = manifestSchema.safeParse({
      ...manifest,
      achievements: [achievement, achievement],
    });
    expect(result.success).toBe(false);
  });
});

describe('liste des jeux', () => {
  it('garde l’id, le nom et le nombre de joueurs, triés par id', () => {
    const parsed = manifestSchema.parse(manifest);
    const index = toGameIndex([{ ...parsed, id: 'zebra' }, parsed], new Set(['zebra']));
    expect(index).toEqual([
      { id: 'demo-game', name: manifest.name, players: manifest.players, source: 'platform' },
      { id: 'zebra', name: manifest.name, players: manifest.players, source: 'imported' },
    ]);
    expect(gameIndexSchema.safeParse(index).success).toBe(true);
    expect(gameIndexSchema.safeParse([{ id: 'x' }]).success).toBe(false);
  });
});
