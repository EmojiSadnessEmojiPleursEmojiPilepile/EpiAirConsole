import { z } from 'zod';

// Jeux extérieurs : import depuis une release GitHub (ADR-0017), jeu local en mode développeur (ADR-0021).
export const GAME_SOURCES = ['platform', 'imported', 'local'] as const;
export const gameSourceSchema = z.enum(GAME_SOURCES);
export type GameSource = z.infer<typeof gameSourceSchema>;

export const GAMES_PATH = '/games/';
export const IMPORTED_GAMES_PATH = '/imported-games/';
// Archive jointe à la release : manifest.json, fichier de crédits et dossier dist/.
export const RELEASE_ASSET_NAME = 'game.zip';

const URL_MAX_LENGTH = 200;
const GITHUB_REPO_URL =
  /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/;

export interface GithubRepo {
  owner: string;
  repo: string;
}

export function parseGithubRepoUrl(url: string): GithubRepo | null {
  const match = GITHUB_REPO_URL.exec(url.trim());
  if (!match || match[2] === '.' || match[2] === '..') return null;
  return { owner: match[1]!, repo: match[2]! };
}

export const githubRepoUrlSchema = z
  .string()
  .trim()
  .max(URL_MAX_LENGTH)
  .refine(
    (url) => parseGithubRepoUrl(url) !== null,
    'Colle le lien d’un dépôt GitHub : https://github.com/<organisation>/<dépôt>.',
  );

const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);

// Adresse d'un jeu local, normalisée avec une barre finale ; null si elle n'est pas locale.
export function normalizeLocalGameUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!LOCAL_HOSTS.has(url.hostname) || url.username || url.password) return null;
  if (url.search || url.hash) return null;
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}

export const localGameUrlSchema = z
  .string()
  .max(URL_MAX_LENGTH)
  .transform((value, context) => {
    const url = normalizeLocalGameUrl(value);
    if (url === null) {
      context.addIssue({
        code: 'custom',
        message: 'Seules les adresses localhost, 127.0.0.1 et [::1] sont acceptées.',
      });
      return z.NEVER;
    }
    return url;
  });

// Adresse de la page du jeu, chargée dans l'iframe de la console.
// Un jeu importé est servi dans le dossier de sa version : une version importée ne change plus.
export function gameUrl(
  source: GameSource,
  game: { id: string; version: string; entry: string },
  localUrl?: string,
): string {
  if (source === 'local') {
    if (localUrl === undefined) throw new Error('Un jeu local a besoin de son adresse.');
    return new URL(game.entry, localUrl).href;
  }
  const id = encodeURIComponent(game.id);
  if (source === 'imported') return `${IMPORTED_GAMES_PATH}${id}/${game.version}/${game.entry}`;
  return `${GAMES_PATH}${id}/${game.entry}`;
}
