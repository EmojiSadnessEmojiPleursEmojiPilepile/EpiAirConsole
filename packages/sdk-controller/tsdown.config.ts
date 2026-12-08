import { defineConfig } from 'tsdown';

const entry = { 'sdk-controller': 'src/index.ts' };

// Un jeu importe ce seul fichier par son adresse : le protocole et Zod sont inclus (ADR-0021).
// Les types incluent ceux du protocole ; ceux de Zod restent importés, car Zod ne peut pas être inclus.
export default defineConfig([
  {
    entry,
    format: 'esm',
    platform: 'browser',
    outDir: 'dist',
    clean: false,
    dts: false,
    deps: { alwaysBundle: ['@capslock/protocol', 'zod'] },
  },
  {
    entry,
    format: 'esm',
    platform: 'browser',
    outDir: 'dist',
    clean: false,
    dts: { emitDtsOnly: true, tsc: { eager: true } },
    deps: { alwaysBundle: ['@capslock/protocol'], neverBundle: ['zod'] },
  },
]);
