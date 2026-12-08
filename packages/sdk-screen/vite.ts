import type { UserConfig } from 'vite';

// Le SDK est servi par la console (ADR-0021) : le build d'un jeu ne l'inclut pas.
export const SDK_IMPORT = /^\/sdk\//;

// Configuration Vite d'un jeu du monorepo, servi par la console à /games/<id>/.
export function gameConfig(config: UserConfig = {}): UserConfig {
  return {
    ...config,
    base: './',
    build: {
      ...config.build,
      rolldownOptions: { ...config.build?.rolldownOptions, external: [SDK_IMPORT] },
    },
  };
}
