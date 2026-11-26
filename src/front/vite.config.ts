import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    host: true, // expose le front sur le réseau local (pour le QR code)
    port: 5173,
  },
});