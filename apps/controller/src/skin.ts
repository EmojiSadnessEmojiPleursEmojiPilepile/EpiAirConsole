import { ASSETS, KEY_SLICE, colorName, keyText, shapeName } from '@capslock/assets';
import { assetSrcset, assetUrl } from '@capslock/protocol';

// Rendus de la banque d'assets : chaque composant prend l'image de sa couleur d'accent.

export function srcset(id: string): string {
  return assetSrcset(id, ASSETS[id]);
}

// Valeur CSS image-set(), pour les images de fond et border-image.
export function imageSet(id: string): string {
  const densities = ASSETS[id] ?? [1];
  return `image-set(${densities.map((density) => `url("${assetUrl(id, density)}") ${density}x`).join(', ')})`;
}

// WebKit (iOS) ne dessine que les coins d'un border-image en image-set() : une seule image, la plus nette.
export function borderImage(id: string): string {
  const densities = ASSETS[id] ?? [1];
  return `url("${assetUrl(id, Math.max(...densities))}")`;
}

export const color = colorName;

export function avatarId(shape: number, playerColor: number): string {
  return `avatar/${shapeName(shape)}-${colorName(playerColor)}`;
}

// Touche découpée en 9 zones : les bords gardent leur forme, le centre s'étire.
export function keyStyle(accent: number): Record<string, string> {
  const name = colorName(accent);
  return {
    '--key-rest': borderImage(`key/rest-${name}`),
    '--key-pressed': borderImage(`key/pressed-${name}`),
    '--key-text': keyText(accent) === 'bone' ? 'var(--color-bone)' : 'var(--color-abyss)',
  };
}

// Cadre découpé de la zone tactile ou de la zone de dessin.
export function frameStyle(kind: 'touchpad' | 'drawing', accent: number): Record<string, string> {
  return { '--frame': borderImage(`key/${kind}-${colorName(accent)}`) };
}

export const KEY_SLICE_CSS = `${KEY_SLICE.top}% ${KEY_SLICE.right}% ${KEY_SLICE.bottom}% ${KEY_SLICE.left}% fill`;
