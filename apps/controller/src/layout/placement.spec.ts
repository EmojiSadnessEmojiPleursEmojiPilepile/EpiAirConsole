import { describe, expect, it } from 'vitest';
import { cellOf, placeComponents } from './placement';

const label = { fr: 'x', en: 'x' };

describe('placement selon area', () => {
  it.each([
    ['left', { row: 2, column: 1 }],
    ['right', { row: 2, column: 3 }],
    ['center', { row: 2, column: 2 }],
    ['top', { row: 1, column: null }],
    ['bottom', { row: 3, column: null }],
    ['left-top', { row: 1, column: 1 }],
    ['bottom-right', { row: 3, column: 3 }],
    ['center-bottom', { row: 3, column: 2 }],
  ])('place %s dans la bonne case', (area, cell) => {
    expect(cellOf(area)).toEqual(cell);
  });

  it('empile les composants d’une même zone dans l’ordre, et trie les zones', () => {
    const cells = placeComponents({
      id: 'main',
      orientation: 'landscape',
      components: [
        { id: 'b', kind: 'button', area: 'right', label },
        { id: 'top', kind: 'status', area: 'top', label },
        { id: 'a', kind: 'button', area: 'right', label },
        { id: 'move', kind: 'dpad', area: 'left', axes: 'both', label },
      ],
    });
    expect(cells.map((cell) => [cell.key, cell.components.map((c) => c.id)])).toEqual([
      ['1-all', ['top']],
      ['2-1', ['move']],
      ['2-3', ['b', 'a']],
    ]);
  });
});
