import { strToU8, zipSync, type Zippable } from 'fflate';
import { demoManifest } from './manifest.ts';

// Archive game.zip d'un jeu valide ; extra ajoute ou remplace des fichiers.
export function gameZip(
  extra: Zippable = {},
  manifest: Record<string, unknown> = {},
): Uint8Array<ArrayBuffer> {
  return zipSync({
    'manifest.json': strToU8(JSON.stringify({ ...demoManifest({ id: 'emoji-arc' }), ...manifest })),
    'CREDITS.md': strToU8('# Crédits'),
    dist: {
      'index.html': strToU8('<p>arc</p>'),
      assets: { 'main.js': strToU8('import "/sdk/v1/sdk-screen.js";') },
    },
    ...extra,
  });
}
