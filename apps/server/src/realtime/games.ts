import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { manifestSchema, type Manifest } from '@capslock/protocol';

export type GameCatalog = ReadonlyMap<string, Manifest>;

function describeIssues(issues: readonly { path: PropertyKey[]; message: string }[]): string {
  return issues
    .map((issue) => `- ${issue.path.join('.') || '(racine)'} : ${issue.message}`)
    .join('\n');
}

// Lit games/<id>/manifest.json. Un manifeste absent ou invalide est ignoré et signalé.
export async function loadGames(gamesDir: string): Promise<GameCatalog> {
  const games = new Map<string, Manifest>();
  const entries = await readdir(gamesDir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const file = join(gamesDir, entry.name, 'manifest.json');
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(file, 'utf8'));
    } catch (error) {
      console.warn(`Jeu ignoré (${entry.name}) : manifest.json illisible.`, String(error));
      continue;
    }
    const result = manifestSchema.safeParse(raw);
    if (!result.success) {
      console.warn(
        `Jeu ignoré (${entry.name}) : manifeste invalide.\n${describeIssues(result.error.issues)}`,
      );
    } else if (result.data.id !== entry.name) {
      console.warn(`Jeu ignoré (${entry.name}) : l'id du manifeste est « ${result.data.id} ».`);
    } else {
      games.set(result.data.id, result.data);
    }
  }
  return games;
}
