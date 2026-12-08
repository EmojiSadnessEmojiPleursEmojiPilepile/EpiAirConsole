import { readFileSync } from 'node:fs';
import { PLAYER_COLOR_COUNT } from '@capslock/protocol';
import { describe, expect, it } from 'vitest';
import { PLAYER_COLOR_VARIABLES, playerColor } from './player-colors.ts';

const palette = readFileSync(new URL('./palette.css', import.meta.url), 'utf8');

describe('couleurs des joueurs', () => {
  it('donne une couleur différente à chaque index de joueur', () => {
    expect(PLAYER_COLOR_VARIABLES).toHaveLength(PLAYER_COLOR_COUNT);
    expect(new Set(PLAYER_COLOR_VARIABLES).size).toBe(PLAYER_COLOR_COUNT);
  });

  it('prend chaque couleur dans la palette', () => {
    for (const variable of PLAYER_COLOR_VARIABLES) {
      expect(palette).toContain(`${variable}:`);
    }
  });

  it('renvoie la variable CSS de la couleur du joueur', () => {
    expect(playerColor(0)).toBe('var(--color-blood-red)');
    expect(playerColor(6)).toBe('var(--color-toxic-green)');
  });

  it('prend la première couleur pour un index inconnu', () => {
    expect(playerColor(42)).toBe('var(--color-blood-red)');
  });
});
