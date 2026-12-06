// Configuration de Vitest pour tout le dépôt.
// Chaque workspace est un projet : il garde sa propre configuration Vite (plugins, alias).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // apps/build.sh est un script, pas un projet : il est exclu.
    projects: ['apps/*', '!apps/build.sh', 'packages/*', 'games/*'],
    // Aucun test n'existe encore. À retirer avec les premiers tests du protocole (#50).
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['apps/*/src/**', 'packages/*/src/**', 'games/*/src/**'],
      // Seuil de 70 % (ADR-0009) : ajoute une entrée par paquet quand il a ses tests.
      thresholds: {},
    },
  },
});
