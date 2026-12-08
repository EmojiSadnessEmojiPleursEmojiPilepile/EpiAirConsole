import type { Layout } from '@capslock/protocol';

type Orientation = Layout['orientation'];

// Seulement sur un écran tactile : sur ordinateur, le plein écran gênerait plus qu'il n'aide.
export function isTouchDevice(win: Window = window): boolean {
  return win.matchMedia?.('(pointer: coarse)').matches ?? false;
}

// Doit suivre un geste de l'utilisateur (appui), sinon le navigateur refuse.
export function requestFullscreen(doc: Document = document): void {
  if (doc.fullscreenElement || typeof doc.documentElement.requestFullscreen !== 'function') return;
  doc.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
}

interface LockableOrientation {
  lock?: (orientation: Orientation) => Promise<void>;
}

// Vrai si le navigateur a verrouillé l'orientation (Android en plein écran ; jamais sur iOS).
export async function lockOrientation(
  orientation: Orientation,
  screenOrientation: LockableOrientation | undefined = screen.orientation as LockableOrientation,
): Promise<boolean> {
  if (typeof screenOrientation?.lock !== 'function') return false;
  try {
    await screenOrientation.lock(orientation);
    return true;
  } catch {
    return false;
  }
}

export function orientationMatches(orientation: Orientation, win: Window = window): boolean {
  return win.matchMedia?.(`(orientation: ${orientation})`).matches ?? true;
}
