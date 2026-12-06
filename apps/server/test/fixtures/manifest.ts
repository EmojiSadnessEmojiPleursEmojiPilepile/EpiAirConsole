import { manifestSchema, type Manifest } from '@capslock/protocol';

export function demoManifest(overrides: Record<string, unknown> = {}): Manifest {
  return manifestSchema.parse({
    id: 'demo-game',
    name: { fr: 'Jeu de démonstration', en: 'Demo game' },
    version: '0.1.0',
    protocol: 1,
    description: { fr: 'Un jeu court.', en: 'A short game.' },
    players: { min: 1, max: 8 },
    durationMinutes: { min: 5, max: 12 },
    category: 'real-time-action',
    entry: 'index.html',
    controllerComponents: ['button', 'cards'],
    accessibility: {
      colorblindModes: true,
      textSize: true,
      slowMode: true,
      soundCaptions: true,
      noFlashing: true,
      noVibration: true,
      playableWithoutSight: false,
    },
    credits: 'CREDITS.md',
    ...overrides,
  });
}

const label = { fr: 'Nom', en: 'Name' };

export const buttonLayout = {
  id: 'jeu',
  orientation: 'landscape',
  components: [
    { id: 'jump', kind: 'button', area: 'right', label },
    { id: 'hand', kind: 'cards', area: 'bottom', label },
  ],
};
