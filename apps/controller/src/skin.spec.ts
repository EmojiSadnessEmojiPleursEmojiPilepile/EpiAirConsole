import { describe, expect, it } from 'vitest';
import { avatarId, frameStyle, imageSet, keyStyle, srcset } from './skin';

describe('rendus de la banque d’assets', () => {
  it('prend la touche de la couleur d’accent, avec un texte lisible', () => {
    const blue = keyStyle(4);
    expect(blue['--key-rest']).toContain('/assets/bank/key/rest-blue@2x.webp');
    expect(blue['--key-pressed']).toContain('/assets/bank/key/pressed-blue@3x.webp');
    expect(blue['--key-text']).toBe('var(--color-bone)');
    expect(keyStyle(2)['--key-text']).toBe('var(--color-abyss)');
  });

  it('donne chaque densité disponible, et seulement elles', () => {
    expect(imageSet('background/portrait')).toBe(
      'image-set(url("/assets/bank/background/portrait@1x.webp") 1x, url("/assets/bank/background/portrait@2x.webp") 2x)',
    );
    expect(srcset('icon/crown').split(', ')).toHaveLength(3);
  });

  it('nomme l’avatar par sa forme et sa couleur', () => {
    expect(avatarId(9, 7)).toBe('avatar/at-silver');
  });

  it('cadre la zone de dessin avec son rendu', () => {
    expect(frameStyle('drawing', 0)['--frame']).toContain('key/drawing-red@1x.webp');
  });
});
