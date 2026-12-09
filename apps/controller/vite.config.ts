/// <reference types="vitest/config" />
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// La console relaie /controller vers ce port : il ne doit pas changer.
const CONTROLLER_DEV_PORT = 5174;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, 'VITE_');

  return {
    plugins: [vue()],
    base: '/controller/',
    test: { environment: 'jsdom' },
    envDir: repoRoot,
    server: {
      host: true,
      port: CONTROLLER_DEV_PORT,
      strictPort: true,
      proxy: {
        // API comptes, santé et liste des jeux (routes du serveur).
        '/api': { target: env.VITE_SERVER_URL || 'http://127.0.0.1:8080', xfwd: true },
        '/health': env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
        '/games': env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
        // Images de la banque d'assets (serveur).
        '/assets/bank': env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
        '/socket.io': {
          target: env.VITE_SERVER_URL || 'http://127.0.0.1:8080',
          ws: true,
        },
      },
    },
  };
});
