import { ASSETS, colorName, shapeName } from '@capslock/assets';
import { assetSrcset } from '@capslock/protocol';

// Avatar d'un joueur dans la banque d'assets : sa forme dans sa couleur, comme sur la manette.
export function avatarSrcset(shape: number, color: number): string {
  const id = `avatar/${shapeName(shape)}-${colorName(color)}`;
  return assetSrcset(id, ASSETS[id]);
}
