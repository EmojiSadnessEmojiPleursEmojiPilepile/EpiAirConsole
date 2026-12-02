import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  // Lit le fichier .env à la racine du dépôt, partagé avec le serveur.
  envDir: '../..',
  server: {
    host: true, // expose le front sur le réseau local (pour le QR code)
    port: 5173,
  },
});