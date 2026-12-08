import {
  DEFAULT_ACCESSIBILITY_OPTIONS,
  accessibilityOptionsSchema,
  type AccessibilityOptions,
} from '@capslock/protocol';
import type { KeyValueStorage } from '../session/session-storage';

export const ACCESSIBILITY_STORAGE_KEY = 'capslock-controller-accessibility';

// Une option inconnue ou abîmée reprend sa valeur par défaut, sans perdre les autres.
export function readAccessibility(storage: KeyValueStorage): AccessibilityOptions {
  let stored: Record<string, unknown> = {};
  try {
    const value: unknown = JSON.parse(storage.getItem(ACCESSIBILITY_STORAGE_KEY) ?? '{}');
    if (typeof value === 'object' && value !== null) stored = value as Record<string, unknown>;
  } catch {
    return { ...DEFAULT_ACCESSIBILITY_OPTIONS };
  }
  const options = { ...DEFAULT_ACCESSIBILITY_OPTIONS };
  for (const key of Object.keys(options) as (keyof AccessibilityOptions)[]) {
    const field = accessibilityOptionsSchema.shape[key].safeParse(stored[key]);
    if (field.success) Object.assign(options, { [key]: field.data });
  }
  return options;
}

export function writeAccessibility(storage: KeyValueStorage, options: AccessibilityOptions): void {
  storage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(options));
}

// Options appliquées par la manette elle-même. « Sans vibration » est lue au moment de vibrer.
export function applyAccessibility(options: AccessibilityOptions, root: HTMLElement): void {
  root.dataset.textSize = options.textSize;
  root.toggleAttribute('data-no-flashing', options.noFlashing);
}
