import { defineConfig, devices } from '@playwright/test';

// Le serveur sert les builds de production de la console et de la manette, avec le jeu de test.
const PORT = 8090;

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  // Le serveur limite la création de salons à 5 par minute et par adresse IP (SECURITY.md).
  // Les tests tournent l'un après l'autre, sans nouvel essai, et chaque fichier crée un seul salon :
  // 4 salons en tout.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  // Les manettes se reconnectent après un rechargement : on leur laisse le temps.
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
  },
  webServer: {
    command:
      'npm run build -w @capslock/sdk-screen -w @capslock/sdk-controller -w @capslock/console -w @capslock/controller && npm run start -w @capslock/server',
    cwd: '..',
    url: `http://127.0.0.1:${PORT}/games/index.json`,
    env: { PORT: String(PORT), GAMES_DIR: 'e2e/fixtures/games' },
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
  projects: [
    // La console tourne sur un ordinateur ; le simulateur y affiche les manettes.
    { name: 'console', testMatch: 'simulator.e2e.ts', use: { ...devices['Desktop Chrome'] } },
    // La manette tourne sur des téléphones émulés (Chromium, avec la taille et le toucher du modèle).
    {
      name: 'mobile-android',
      testMatch: ['controller.e2e.ts', 'a11y/*.e2e.ts'],
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'mobile-iphone',
      testMatch: 'controller.e2e.ts',
      // L'audit d'accessibilité tourne une fois, sur le premier téléphone.
      testIgnore: 'a11y/**',
      use: { ...devices['iPhone 15'], browserName: 'chromium' },
    },
  ],
});
