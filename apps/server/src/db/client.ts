import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../generated/prisma/client.ts';

const DEFAULT_CONNECT_TIMEOUT_MS = 3_000;

export interface DatabaseClient {
  $queryRawUnsafe(query: string): Promise<unknown>;
  $disconnect(): Promise<void>;
}

export interface Database<TClient extends DatabaseClient = PrismaClient> {
  readonly prisma: TClient;
  close(): Promise<void>;
}

export interface DatabaseLogger {
  info(message: string): void;
  warn(message: string, detail?: string): void;
}

export interface DatabaseOptions<TClient extends DatabaseClient = PrismaClient> {
  databaseUrl?: string;
  connectTimeoutMs?: number;
  factory?: (databaseUrl: string, connectTimeoutMs: number) => Database<TClient>;
  logger?: DatabaseLogger;
}

// Masque les identifiants éventuellement présents dans un message d'erreur PostgreSQL.
export function sanitizeDatabaseError(error: unknown, databaseUrl?: string): string {
  let message = error instanceof Error ? error.message : String(error);
  if (databaseUrl) {
    message = message.replaceAll(databaseUrl, '[DATABASE_URL]');
    try {
      const parsed = new URL(databaseUrl);
      if (parsed.password) {
        message = message.replaceAll(parsed.password, '[REDACTED]');
        message = message.replaceAll(decodeURIComponent(parsed.password), '[REDACTED]');
      }
    } catch {
      // URL mal formée : on masque les motifs d'identifiants génériques ci-dessous.
    }
  }
  return message.replace(/(postgres(?:ql)?:\/\/[^:\s/]+:)[^@\s/]+@/gi, '$1[REDACTED]@');
}

export function createPrismaDatabase(
  databaseUrl: string,
  connectTimeoutMs: number = DEFAULT_CONNECT_TIMEOUT_MS,
): Database<PrismaClient> {
  const pool = new Pool({
    connectionString: databaseUrl,
    connectionTimeoutMillis: connectTimeoutMs,
  });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  return {
    prisma,
    async close(): Promise<void> {
      await prisma.$disconnect();
      await pool.end();
    },
  };
}

// Connexion tolérante aux pannes : le mode invité continue si PostgreSQL est absent ou arrêté (ADR-0012).
export async function connectDatabase<TClient extends DatabaseClient = PrismaClient>(
  options: DatabaseOptions<TClient> = {},
): Promise<Database<TClient> | null> {
  const logger = options.logger ?? console;
  const databaseUrl = options.databaseUrl?.trim();
  if (!databaseUrl) {
    logger.info('Base de données non configurée (DATABASE_URL absent) : mode invité uniquement.');
    return null;
  }

  const timeoutMs = options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
  const factory =
    options.factory ??
    (createPrismaDatabase as unknown as (url: string, timeout: number) => Database<TClient>);

  let database: Database<TClient> | undefined;
  try {
    database = factory(databaseUrl, timeoutMs);
    await database.prisma.$queryRawUnsafe('SELECT 1');
  } catch (error) {
    logger.warn(
      'Base de données PostgreSQL indisponible : le serveur démarre en mode invité uniquement.',
      sanitizeDatabaseError(error, databaseUrl),
    );
    await database?.close().catch(() => undefined);
    return null;
  }

  logger.info('Base de données PostgreSQL connectée.');
  return database;
}
