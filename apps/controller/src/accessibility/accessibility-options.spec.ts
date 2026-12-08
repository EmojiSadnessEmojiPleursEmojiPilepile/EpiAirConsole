import { DEFAULT_ACCESSIBILITY_OPTIONS } from '@capslock/protocol';
import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../session/fake-socket';
import {
  ACCESSIBILITY_STORAGE_KEY,
  applyAccessibility,
  readAccessibility,
  writeAccessibility,
} from './accessibility-options';

describe('préférences d’accessibilité', () => {
  it('donne les options par défaut au premier lancement', () => {
    expect(readAccessibility(new MemoryStorage())).toEqual(DEFAULT_ACCESSIBILITY_OPTIONS);
  });

  it('relit les options gardées', () => {
    const storage = new MemoryStorage();
    const options = { ...DEFAULT_ACCESSIBILITY_OPTIONS, colorblindMode: 'tritanopia' } as const;
    writeAccessibility(storage, options);
    expect(readAccessibility(storage)).toEqual(options);
  });

  it('garde les options valides quand une autre est abîmée', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      ACCESSIBILITY_STORAGE_KEY,
      JSON.stringify({ noFlashing: true, textSize: 'énorme' }),
    );
    expect(readAccessibility(storage)).toEqual({
      ...DEFAULT_ACCESSIBILITY_OPTIONS,
      noFlashing: true,
    });
  });

  it('ignore une valeur illisible', () => {
    const storage = new MemoryStorage();
    storage.setItem(ACCESSIBILITY_STORAGE_KEY, '{pas du json');
    expect(readAccessibility(storage)).toEqual(DEFAULT_ACCESSIBILITY_OPTIONS);
    storage.setItem(ACCESSIBILITY_STORAGE_KEY, '42');
    expect(readAccessibility(storage)).toEqual(DEFAULT_ACCESSIBILITY_OPTIONS);
  });

  it('applique la taille du texte et « sans clignotement » à la page', () => {
    const root = document.createElement('html');
    applyAccessibility(
      { ...DEFAULT_ACCESSIBILITY_OPTIONS, textSize: 'x-large', noFlashing: true },
      root,
    );
    expect(root.dataset.textSize).toBe('x-large');
    expect(root.hasAttribute('data-no-flashing')).toBe(true);
    applyAccessibility(DEFAULT_ACCESSIBILITY_OPTIONS, root);
    expect(root.dataset.textSize).toBe('normal');
    expect(root.hasAttribute('data-no-flashing')).toBe(false);
  });
});
