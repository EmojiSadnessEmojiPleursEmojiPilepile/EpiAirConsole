import type { AccessibilityOptions } from '@capslock/protocol';

// Remplace la vibration quand le téléphone ne vibre pas (iOS) : un son et un retour visuel.
export interface HapticsOutput {
  vibrate?: (pattern: number[]) => boolean;
  beep: (durationMs: number) => void;
  // Allume ou éteint le retour visuel (bord de l'écran).
  show: (visible: boolean) => void;
}

// Un motif alterne vibration et pause, en millisecondes : [vibre, pause, vibre…].
export function playHaptics(
  pattern: number[],
  options: Pick<AccessibilityOptions, 'noVibration' | 'noFlashing'>,
  output: HapticsOutput,
): void {
  if (options.noVibration) return;
  if (output.vibrate?.(pattern)) return;
  let at = 0;
  pattern.forEach((duration, index) => {
    if (index % 2 === 0 && duration > 0) {
      setTimeout(() => output.beep(duration), at);
      // Sans clignotement : un seul retour fixe pour tout le motif, pas d'allumage répété.
      if (!options.noFlashing) {
        setTimeout(() => output.show(true), at);
        setTimeout(() => output.show(false), at + duration);
      }
    }
    at += duration;
  });
  if (options.noFlashing && at > 0) {
    output.show(true);
    setTimeout(() => output.show(false), at);
  }
}

// Le son demande un geste de l'utilisateur avant de jouer : le contexte se crée au premier appui.
export function createBeeper(win: Window & typeof globalThis = window): {
  unlock: () => void;
  beep: (durationMs: number) => void;
} {
  let context: AudioContext | null = null;
  return {
    unlock() {
      if (context || typeof win.AudioContext !== 'function') return;
      context = new win.AudioContext();
      void context.resume();
    },
    beep(durationMs) {
      if (!context) return;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 440;
      gain.gain.value = 0.15;
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + Math.min(durationMs, 500) / 1000);
    },
  };
}
