import { layoutSchema } from '@capslock/protocol';
import { describe, expect, it } from 'vitest';
import { chooseOrientation, gridArea, placeComponents } from './placement';

const label = { fr: 'x', en: 'x' };

const both = layoutSchema.parse({
  id: 'main',
  components: [
    { id: 'b', kind: 'button', label },
    { id: 'top', kind: 'status', label },
    { id: 'a', kind: 'button', label },
    { id: 'move', kind: 'dpad', axes: 'both', label },
  ],
  portrait: {
    columns: 2,
    rows: 3,
    positions: {
      top: { x: 0, y: 0, w: 2 },
      move: { x: 0, y: 1, w: 2 },
      a: { x: 0, y: 2 },
      b: { x: 1, y: 2 },
    },
  },
  landscape: {
    columns: 3,
    rows: 2,
    positions: {
      top: { x: 0, y: 0, w: 3 },
      move: { x: 0, y: 1 },
      b: { x: 1, y: 1 },
      a: { x: 2, y: 1 },
    },
  },
});

const portraitOnly = layoutSchema.parse({ ...both, landscape: undefined });

describe('placement sur la grille du jeu', () => {
  it("suit l'orientation du téléphone quand le jeu a les deux grilles", () => {
    expect(chooseOrientation(both, 'portrait')).toBe('portrait');
    expect(chooseOrientation(both, 'landscape')).toBe('landscape');
  });

  it("garde l'orientation imposée par le jeu", () => {
    expect(chooseOrientation(portraitOnly, 'landscape')).toBe('portrait');
    expect(placeComponents(portraitOnly, 'landscape').grid.columns).toBe(2);
  });

  it('range les composants dans l’ordre de lecture : ligne, puis colonne', () => {
    const ids = (screen: 'portrait' | 'landscape') =>
      placeComponents(both, screen).items.map((item) => item.component.id);
    expect(ids('portrait')).toEqual(['top', 'move', 'a', 'b']);
    expect(ids('landscape')).toEqual(['top', 'move', 'b', 'a']);
  });

  it('traduit une case en zone CSS Grid', () => {
    expect(gridArea({ x: 0, y: 1, w: 2, h: 1 })).toBe('2 / 1 / span 1 / span 2');
  });
});
