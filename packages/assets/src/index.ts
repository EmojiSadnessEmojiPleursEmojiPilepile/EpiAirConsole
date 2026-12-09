import { PLAYER_COLOR_COUNT, PLAYER_SHAPE_COUNT } from '@capslock/protocol';
import bank from '../assets.json' with { type: 'json' };

export type PlayerColorName = (typeof bank.colors)[number];
export type KeyText = 'abyss' | 'bone';

// Noms des fichiers de la banque, dans l'ordre des index `color` et `shape` des joueurs.
export const COLOR_NAMES: readonly string[] = bank.colors;
export const SHAPE_NAMES: readonly string[] = bank.shapes;

// Densités disponibles pour chaque image (les fonds n'ont que @1x et @2x).
export const ASSETS: Readonly<Record<string, readonly number[]>> = bank.assets;

// Découpage en 9 zones des touches, en pourcentage du rendu.
export const KEY_SLICE = bank.key.slice;
export const CARD_RATIO = bank.card.ratio;

export function colorName(color: number): string {
  return COLOR_NAMES[color] ?? COLOR_NAMES[0]!;
}

export function shapeName(shape: number): string {
  return SHAPE_NAMES[shape] ?? SHAPE_NAMES[0]!;
}

// Couleur du texte posé sur une touche : contraste mesuré d'au moins 4,5:1.
export function keyText(color: number): KeyText {
  return (bank.key.text as Record<string, KeyText>)[colorName(color)] ?? 'abyss';
}

export function keyContrast(color: number): number {
  return (bank.key.contrast as Record<string, number>)[colorName(color)] ?? 0;
}

if (COLOR_NAMES.length !== PLAYER_COLOR_COUNT || SHAPE_NAMES.length !== PLAYER_SHAPE_COUNT) {
  throw new Error('La banque doit avoir une image par couleur et par forme de joueur.');
}
