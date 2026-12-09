import { fileURLToPath } from 'node:url';
import { defineConfig } from 'prisma/config';

// Charge le .env à la racine du monorepo s'il existe (sans écraser les variables déjà définies).
try {
  process.loadEnvFile(fileURLToPath(new URL('../../.env', import.meta.url)));
} catch {
  // Fichier .env absent (ex. CI ou production avec variables d'environnement système).
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
