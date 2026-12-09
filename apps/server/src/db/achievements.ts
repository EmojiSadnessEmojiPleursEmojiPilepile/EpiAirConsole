import type { GameCatalog } from '../realtime/games.ts';
import type { DatabaseLogger } from './client.ts';
import { sanitizeDatabaseError } from './client.ts';

export interface AchievementUpsertInput {
  where: {
    gameId_achievementId: {
      gameId: string;
      achievementId: string;
    };
  };
  create: {
    gameId: string;
    achievementId: string;
    name: { fr: string; en: string };
    description: { fr: string; en: string };
  };
  update: {
    name: { fr: string; en: string };
    description: { fr: string; en: string };
  };
}

export interface AchievementStore {
  achievement: {
    upsert(args: AchievementUpsertInput): Promise<unknown>;
  };
}

// Synchronise les succès déclarés dans les manifestes de jeux vers la table Achievement.
export async function syncGameAchievements(
  store: AchievementStore | null,
  games: GameCatalog,
  logger: DatabaseLogger = console,
): Promise<number> {
  if (!store) return 0;

  let synced = 0;
  try {
    for (const manifest of games.values()) {
      for (const achievement of manifest.achievements) {
        await store.achievement.upsert({
          where: {
            gameId_achievementId: {
              gameId: manifest.id,
              achievementId: achievement.id,
            },
          },
          create: {
            gameId: manifest.id,
            achievementId: achievement.id,
            name: achievement.name,
            description: achievement.description,
          },
          update: {
            name: achievement.name,
            description: achievement.description,
          },
        });
        synced += 1;
      }
    }
  } catch (error) {
    logger.warn(
      'Impossible de synchroniser les succès des jeux en base (migrations non appliquées ?).',
      sanitizeDatabaseError(error),
    );
    return synced;
  }

  if (synced > 0) logger.info(`Succès synchronisés en base : ${synced}`);
  return synced;
}
