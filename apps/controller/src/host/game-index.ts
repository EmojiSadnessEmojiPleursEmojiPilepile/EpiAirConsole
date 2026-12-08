import { GAME_INDEX_PATH, gameIndexSchema, type GameIndexEntry } from '@capslock/protocol';

// Liste des jeux servie par le serveur ; null si elle manque ou est illisible.
export async function fetchGameIndex(
  fetcher: (path: string) => Promise<Response> = (path) => fetch(path),
): Promise<GameIndexEntry[] | null> {
  try {
    const response = await fetcher(GAME_INDEX_PATH);
    if (!response.ok) return null;
    const parsed = gameIndexSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
