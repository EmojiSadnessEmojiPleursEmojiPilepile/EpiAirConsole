import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  connectDatabase,
  sanitizeDatabaseError,
  syncGameAchievements,
  type AchievementStore,
  type AchievementUpsertInput,
  type Database,
  type DatabaseClient,
  type DatabaseLogger,
} from '../src/db/index.ts';
import type { GameCatalog } from '../src/realtime/games.ts';
import { demoManifest } from './fixtures/manifest.ts';

function fakeLogger(): { logger: DatabaseLogger; info: string[]; warn: string[] } {
  const info: string[] = [];
  const warn: string[] = [];
  return {
    logger: {
      info: (message) => info.push(message),
      warn: (message, detail) => warn.push(detail ? `${message} ${detail}` : message),
    },
    info,
    warn,
  };
}

describe('sanitizeDatabaseError', () => {
  it('masque le mot de passe et l’URL de la base dans les messages d’erreur', () => {
    const url = 'postgresql://capslock:s3cr%40t@db.local:5432/capslock';
    const err = new Error(`Connexion refusée pour ${url} (mot de passe s3cr@t)`);
    const safe = sanitizeDatabaseError(err, url);
    expect(safe).not.toContain('s3cr@t');
    expect(safe).not.toContain('s3cr%40t');
    expect(safe).toContain('[DATABASE_URL]');
    expect(safe).toContain('[REDACTED]');
  });

  it('masque aussi une chaîne de connexion PostgreSQL sans databaseUrl fourni', () => {
    const safe = sanitizeDatabaseError('échec postgres://user:topsecret@localhost:5432/app');
    expect(safe).not.toContain('topsecret');
    expect(safe).toContain('postgres://user:[REDACTED]@localhost:5432/app');
  });

  it('gère une URL mal formée sans lever d’erreur', () => {
    const safe = sanitizeDatabaseError(new Error('erreur'), 'not-a-valid-url');
    expect(safe).toBe('erreur');
  });
});

describe('connectDatabase', () => {
  it('retourne null en mode invité quand DATABASE_URL est absent ou vide', async () => {
    const logs = fakeLogger();
    expect(await connectDatabase({ logger: logs.logger })).toBeNull();
    expect(await connectDatabase({ databaseUrl: '   ', logger: logs.logger })).toBeNull();
    expect(logs.info).toHaveLength(2);
    expect(logs.warn).toHaveLength(0);
  });

  it('connecte la base et retourne son accès quand SELECT 1 réussit', async () => {
    const logs = fakeLogger();
    const query = vi.fn().mockResolvedValue([{ '?column?': 1 }]);
    const close = vi.fn().mockResolvedValue(undefined);
    const fakeDb: Database<DatabaseClient> = {
      prisma: { $queryRawUnsafe: query, $disconnect: vi.fn().mockResolvedValue(undefined) },
      close,
    };

    const db = await connectDatabase({
      databaseUrl: 'postgresql://capslock:dev@localhost:5432/capslock',
      factory: () => fakeDb,
      logger: logs.logger,
    });

    expect(db).toBe(fakeDb);
    expect(query).toHaveBeenCalledWith('SELECT 1');
    expect(close).not.toHaveBeenCalled();
    expect(logs.info[0]).toContain('connectée');
  });

  it('bascule proprement en mode invité si la connexion échoue et ferme les ressources', async () => {
    const logs = fakeLogger();
    const close = vi.fn().mockResolvedValue(undefined);
    const url = 'postgresql://capslock:mon-secret@localhost:5432/capslock';
    const fakeDb: Database<DatabaseClient> = {
      prisma: {
        $queryRawUnsafe: vi.fn().mockRejectedValue(new Error(`ECONNREFUSED ${url}`)),
        $disconnect: vi.fn().mockResolvedValue(undefined),
      },
      close,
    };

    const db = await connectDatabase({
      databaseUrl: url,
      factory: () => fakeDb,
      logger: logs.logger,
    });

    expect(db).toBeNull();
    expect(close).toHaveBeenCalledOnce();
    expect(logs.warn[0]).toContain('indisponible');
    expect(logs.warn[0]).not.toContain('mon-secret');
  });

  it('bascule proprement en mode invité si la fabrique lève une exception', async () => {
    const logs = fakeLogger();
    const db = await connectDatabase({
      databaseUrl: 'postgresql://capslock:secret@localhost:5432/capslock',
      factory: () => {
        throw new Error('URL invalide');
      },
      logger: logs.logger,
    });

    expect(db).toBeNull();
    expect(logs.warn[0]).toContain('URL invalide');
  });

  it('gère l’indisponibilité de PostgreSQL avec le vrai client Prisma et pg', async () => {
    const logs = fakeLogger();
    const db = await connectDatabase({
      databaseUrl: 'postgresql://capslock:secret@127.0.0.1:1/capslock',
      connectTimeoutMs: 300,
      logger: logs.logger,
    });

    expect(db).toBeNull();
    expect(logs.warn[0]).toContain('mode invité');
    expect(logs.warn[0]).not.toContain('secret');
  });
});

describe('syncGameAchievements', () => {
  it('ne fait rien si la base est indisponible', async () => {
    const games: GameCatalog = new Map([['demo-game', demoManifest()]]);
    expect(await syncGameAchievements(null, games)).toBe(0);
  });

  it('synchronise tous les succès déclarés dans les manifestes des jeux', async () => {
    const logs = fakeLogger();
    const calls: AchievementUpsertInput[] = [];
    const store: AchievementStore = {
      achievement: {
        upsert: async (args) => {
          calls.push(args);
        },
      },
    };
    const withAchievements = demoManifest({
      id: 'quiz-vocal',
      achievements: [
        {
          id: 'first-win',
          name: { fr: 'Première victoire', en: 'First win' },
          description: { fr: 'Gagner une partie.', en: 'Win a match.' },
        },
        {
          id: 'perfect',
          name: { fr: 'Sans faute', en: 'Flawless' },
          description: { fr: 'Tout juste.', en: 'All correct.' },
        },
      ],
    });
    const withoutAchievements = demoManifest({ id: 'arena-rush', achievements: [] });
    const games: GameCatalog = new Map([
      [withAchievements.id, withAchievements],
      [withoutAchievements.id, withoutAchievements],
    ]);

    const count = await syncGameAchievements(store, games, logs.logger);

    expect(count).toBe(2);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual({
      where: { gameId_achievementId: { gameId: 'quiz-vocal', achievementId: 'first-win' } },
      create: {
        gameId: 'quiz-vocal',
        achievementId: 'first-win',
        name: { fr: 'Première victoire', en: 'First win' },
        description: { fr: 'Gagner une partie.', en: 'Win a match.' },
      },
      update: {
        name: { fr: 'Première victoire', en: 'First win' },
        description: { fr: 'Gagner une partie.', en: 'Win a match.' },
      },
    });
    expect(logs.info[0]).toContain('2');
  });

  it('signale un avertissement sans planter si la synchronisation échoue', async () => {
    const logs = fakeLogger();
    const store: AchievementStore = {
      achievement: {
        upsert: vi.fn().mockRejectedValue(new Error('relation "achievements" does not exist')),
      },
    };
    const manifest = demoManifest({
      achievements: [
        {
          id: 'first-win',
          name: { fr: 'Victoire', en: 'Win' },
          description: { fr: 'Gagner.', en: 'Win.' },
        },
      ],
    });
    const games: GameCatalog = new Map([[manifest.id, manifest]]);

    const count = await syncGameAchievements(store, games, logs.logger);

    expect(count).toBe(0);
    expect(logs.warn[0]).toContain('migrations');
  });
});

describe('schéma Prisma et migration initiale', () => {
  it('définit les sept tables persistantes et la suppression en cascade des comptes', async () => {
    const migrationPath = fileURLToPath(
      new URL('../prisma/migrations/20261209000000_init/migration.sql', import.meta.url),
    );
    const sql = await readFile(migrationPath, 'utf8');

    for (const table of [
      'accounts',
      'sessions',
      'matches',
      'match_results',
      'achievements',
      'account_achievements',
      'favorite_games',
    ]) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }

    // Toutes les clés étrangères pointant vers accounts suppriment en cascade (PF-PRO-05).
    const accountForeignKeys = [
      'ALTER TABLE "sessions" ADD CONSTRAINT "sessions_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE',
      'ALTER TABLE "match_results" ADD CONSTRAINT "match_results_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE',
      'ALTER TABLE "account_achievements" ADD CONSTRAINT "account_achievements_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE',
      'ALTER TABLE "favorite_games" ADD CONSTRAINT "favorite_games_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE',
    ];
    for (const fk of accountForeignKeys) {
      expect(sql).toContain(fk);
    }
  });
});
