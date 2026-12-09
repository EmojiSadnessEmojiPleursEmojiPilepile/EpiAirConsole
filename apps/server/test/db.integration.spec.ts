import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectDatabase, type Database } from '../src/db/index.ts';

// Exécuté uniquement lorsqu'une base PostgreSQL de test est configurée (DATABASE_URL).
const databaseUrl = process.env.DATABASE_URL?.trim();

describe.runIf(Boolean(databaseUrl))('intégration PostgreSQL (suppression en cascade)', () => {
  let db: Database | null = null;
  const suffix = randomUUID().slice(0, 8);
  const gameId = `test-game-${suffix}`;
  const achievementId = 'first-win';
  let matchId = '';

  beforeAll(async () => {
    db = await connectDatabase({ databaseUrl });
    expect(db).not.toBeNull();
  });

  afterAll(async () => {
    if (!db) return;
    if (matchId) {
      await db.prisma.match.deleteMany({ where: { id: matchId } });
    }
    await db.prisma.achievement.deleteMany({ where: { gameId, achievementId } });
    await db.close();
  });

  it('supprime sessions, résultats, succès débloqués et favoris en cascade tout en gardant Match', async () => {
    expect(db).not.toBeNull();
    const prisma = db!.prisma;

    const account = await prisma.account.create({
      data: {
        username: `test_${suffix}`,
        passwordHash: '$argon2id$v=19$m=65536,t=3,p=1$fake$hash',
        email: `test_${suffix}@example.invalid`,
        avatar: { kind: 'preset', id: 'cat' },
        accessibility: { textSize: 'normal', noFlashing: false, noVibration: false },
        locale: 'fr',
      },
    });

    await prisma.session.create({
      data: {
        id: `sess_${suffix}`,
        accountId: account.id,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });

    const match = await prisma.match.create({
      data: {
        gameId,
        gameVersion: '1.0.0',
        startedAt: new Date(Date.now() - 60_000),
        endedAt: new Date(),
        playerCount: 4,
      },
    });
    matchId = match.id;

    await prisma.matchResult.create({
      data: {
        matchId: match.id,
        accountId: account.id,
        score: 1200,
        rank: 1,
      },
    });

    await prisma.achievement.create({
      data: {
        gameId,
        achievementId,
        name: { fr: 'Première victoire', en: 'First win' },
        description: { fr: 'Gagner une partie.', en: 'Win a match.' },
      },
    });

    await prisma.accountAchievement.create({
      data: {
        accountId: account.id,
        gameId,
        achievementId,
      },
    });

    await prisma.favoriteGame.create({
      data: {
        accountId: account.id,
        gameId,
      },
    });

    // Suppression du compte (PF-PRO-05 / DATA_MODEL.md section 6)
    await prisma.account.delete({ where: { id: account.id } });

    expect(await prisma.session.count({ where: { accountId: account.id } })).toBe(0);
    expect(await prisma.matchResult.count({ where: { accountId: account.id } })).toBe(0);
    expect(await prisma.accountAchievement.count({ where: { accountId: account.id } })).toBe(0);
    expect(await prisma.favoriteGame.count({ where: { accountId: account.id } })).toBe(0);
    // La partie reste enregistrée sans lien vers le compte supprimé.
    expect(await prisma.match.findUnique({ where: { id: match.id } })).not.toBeNull();
  });
});
