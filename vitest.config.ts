import { defineConfig } from 'vitest/config';

const MIN_COVERAGE = { lines: 70, functions: 70, branches: 70, statements: 70 };

export default defineConfig({
  test: {
    // apps/build.sh est un script, pas un projet : il est exclu.
    projects: ['apps/*', '!apps/build.sh', 'packages/*', 'games/*'],
    coverage: {
      provider: 'v8',
      include: ['apps/*/src/**', 'packages/*/src/**', 'games/*/src/**'],
      exclude: ['apps/server/src/generated/**'],
      // Seuil de l'ADR-0009 : une entrée par paquet, ajoutée avec ses premiers tests.
      thresholds: {
        'packages/sdk-screen/src/**': MIN_COVERAGE,
        'packages/protocol/src/**': MIN_COVERAGE,
        'packages/sdk-controller/src/**': MIN_COVERAGE,
        'packages/assets/src/**': MIN_COVERAGE,
        // index.ts (prototype de chat et démarrage) n'a pas de seuil avant son retrait (#76).
        'apps/server/src/realtime/**': MIN_COVERAGE,
        'apps/server/src/db/**': MIN_COVERAGE,
        'apps/server/src/auth/**': MIN_COVERAGE,
        'apps/console/src/game/**': MIN_COVERAGE,
        'apps/controller/src/**': MIN_COVERAGE,
      },
    },
  },
});
