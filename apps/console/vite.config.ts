import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, 'VITE_');

  return {
    plugins: [vue()],
    // Lit le fichier .env à la racine du dépôt, partagé avec le serveur.
    envDir: repoRoot,
    server: {
      host: true,
      port: 5173,
      proxy: {
        '/ws': {
          target: env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
          ws: true,
        },
        '/socket.io': {
          target: env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
          ws: true,
        },
        // La manette a son propre serveur Vite ; ws relaie aussi son rechargement à chaud.
        '/controller': { target: 'http://127.0.0.1:5174', ws: true },
        // Le serveur sert le SDK, les jeux et l'API, comme en production.
        '/api': { target: env.VITE_SERVER_URL || 'http://127.0.0.1:8080', xfwd: true },
        '/health': env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
        '/sdk': env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
        '/games': env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
        '/imported-games': env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
        '/assets/bank': env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
      },
    },
  };
});
