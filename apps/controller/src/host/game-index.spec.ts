import { describe, expect, it } from 'vitest';
import { fetchGameIndex } from './game-index';

const games = [
  { id: 'demo', name: { fr: 'Démo', en: 'Demo' }, players: { min: 1, max: 4 }, source: 'platform' },
];
const answer =
  (body: unknown, ok = true) =>
  () =>
    Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response);

describe('liste des jeux', () => {
  it('lit /games/index.json', async () => {
    let asked = '';
    const list = await fetchGameIndex((path) => {
      asked = path;
      return answer(games)();
    });
    expect(asked).toBe('/games/index.json');
    expect(list).toEqual(games);
  });

  it('renvoie null pour une réponse refusée, illisible ou une erreur réseau', async () => {
    expect(await fetchGameIndex(answer(games, false))).toBeNull();
    expect(await fetchGameIndex(answer([{ id: 'x' }]))).toBeNull();
    expect(await fetchGameIndex(() => Promise.reject(new Error('hors ligne')))).toBeNull();
  });
});
