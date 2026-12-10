import { z } from 'zod';
import { MAX_PLAYERS, componentKindSchema, localizedTextSchema, slugSchema } from './common.ts';
import { gameSourceSchema } from './external-games.ts';

export const MANIFEST_DESCRIPTION_MAX_LENGTH = 500;
export const MAX_DURATION_MINUTES = 120;
export const MAX_ACHIEVEMENTS = 50;

export const semverSchema = z.string().regex(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);

// Chemin dans le dossier du jeu : pas de chemin absolu, pas de « .. », pas d'adresse.
const relativePathSchema = z
  .string()
  .max(200)
  .regex(/^[A-Za-z0-9_-][A-Za-z0-9._/-]*$/)
  .refine((path) => !path.split('/').includes('..'), 'Le chemin sort du dossier du jeu.');

const longTextSchema = z.object({
  fr: z.string().min(1).max(MANIFEST_DESCRIPTION_MAX_LENGTH),
  en: z.string().min(1).max(MANIFEST_DESCRIPTION_MAX_LENGTH),
});

function range(max: number) {
  return z
    .object({ min: z.int().min(1).max(max), max: z.int().min(1).max(max) })
    .refine((r) => r.min <= r.max, 'min doit être inférieur ou égal à max.');
}

export const manifestSchema = z.strictObject({
  id: slugSchema,
  name: localizedTextSchema,
  version: semverSchema,
  protocol: z.int().min(1),
  description: longTextSchema,
  players: range(MAX_PLAYERS),
  durationMinutes: range(MAX_DURATION_MINUTES),
  category: slugSchema,
  entry: relativePathSchema.refine((path) => path.endsWith('.html'), 'entry doit être un .html.'),
  controllerComponents: z
    .array(componentKindSchema)
    .min(1)
    .refine((kinds) => new Set(kinds).size === kinds.length, 'Un composant est listé deux fois.'),
  accessibility: z.strictObject({
    colorblindModes: z.boolean(),
    textSize: z.boolean(),
    slowMode: z.boolean(),
    soundCaptions: z.boolean(),
    noFlashing: z.boolean(),
    noVibration: z.boolean(),
    playableWithoutSight: z.boolean(),
  }),
  achievements: z
    .array(
      z.strictObject({ id: slugSchema, name: localizedTextSchema, description: longTextSchema }),
    )
    .max(MAX_ACHIEVEMENTS)
    .refine(
      (items) => new Set(items.map((item) => item.id)).size === items.length,
      'Deux succès ont le même id.',
    )
    .default([]),
  credits: relativePathSchema,
});
export type Manifest = z.infer<typeof manifestSchema>;

// Liste des jeux servie par GET /games/index.json : la manette de l'hôte y choisit le jeu.
export const GAME_INDEX_PATH = '/games/index.json';
// source : 'imported' pour un jeu importé, non vérifié par l'équipe.
export const gameIndexEntrySchema = manifestSchema
  .pick({ id: true, name: true, players: true })
  .extend({ source: gameSourceSchema.exclude(['local']) });
export const gameIndexSchema = z.array(gameIndexEntrySchema);
export type GameIndexEntry = z.infer<typeof gameIndexEntrySchema>;

export function toGameIndex(
  manifests: Iterable<Manifest>,
  imported: ReadonlySet<string> = new Set(),
): GameIndexEntry[] {
  return [...manifests]
    .map(({ id, name, players }) => ({
      id,
      name,
      players,
      source: imported.has(id) ? ('imported' as const) : ('platform' as const),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}
