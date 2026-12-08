import { DEFAULT_ACCESSIBILITY_OPTIONS } from '@capslock/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBeeper, playHaptics } from './haptics';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function output(vibrates = false) {
  const visible: boolean[] = [];
  return {
    visible,
    output: {
      vibrate: vi.fn(() => vibrates),
      beep: vi.fn(),
      show: (value: boolean) => visible.push(value),
    },
  };
}

describe('vibration', () => {
  it('fait vibrer le téléphone quand il le peut', () => {
    const { output: out, visible } = output(true);
    playHaptics([200, 100, 200], DEFAULT_ACCESSIBILITY_OPTIONS, out);
    vi.runAllTimers();
    expect(out.vibrate).toHaveBeenCalledWith([200, 100, 200]);
    expect(out.beep).not.toHaveBeenCalled();
    expect(visible).toEqual([]);
  });

  it('sinon, joue un son et allume le bord à chaque vibration du motif', () => {
    const { output: out, visible } = output(false);
    playHaptics([200, 100, 0, 50, 300], DEFAULT_ACCESSIBILITY_OPTIONS, out);
    vi.advanceTimersByTime(0);
    expect(visible).toEqual([true]);
    vi.advanceTimersByTime(200);
    expect(visible).toEqual([true, false]);
    vi.runAllTimers();
    expect(visible).toEqual([true, false, true, false]);
    expect(out.beep.mock.calls).toEqual([[200], [300]]);
  });

  it('sans clignotement, garde un seul retour fixe pendant tout le motif', () => {
    const { output: out, visible } = output(false);
    playHaptics([200, 100, 200], { noVibration: false, noFlashing: true }, out);
    expect(visible).toEqual([true]);
    vi.advanceTimersByTime(499);
    expect(visible).toEqual([true]);
    vi.advanceTimersByTime(1);
    expect(visible).toEqual([true, false]);
    expect(out.beep).toHaveBeenCalledTimes(2);
  });

  it('ne fait rien avec l’option « sans vibration »', () => {
    const { output: out, visible } = output(true);
    playHaptics([200], { noVibration: true, noFlashing: false }, out);
    vi.runAllTimers();
    expect(out.vibrate).not.toHaveBeenCalled();
    expect(out.beep).not.toHaveBeenCalled();
    expect(visible).toEqual([]);
  });
});

describe('son de remplacement', () => {
  it('se tait tant que le joueur n’a pas touché l’écran', () => {
    const AudioContext = vi.fn();
    const beeper = createBeeper({ AudioContext } as unknown as Window & typeof globalThis);
    beeper.beep(100);
    expect(AudioContext).not.toHaveBeenCalled();
  });

  it('joue un son court après le premier appui', () => {
    const oscillator = {
      frequency: { value: 0 },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    const gain = { gain: { value: 0 }, connect: vi.fn() };
    oscillator.connect.mockReturnValue(gain);
    const context = {
      currentTime: 1,
      destination: {},
      resume: vi.fn(() => Promise.resolve()),
      createOscillator: () => oscillator,
      createGain: () => gain,
    };
    const AudioContext = vi.fn(function () {
      return context;
    });
    const beeper = createBeeper({ AudioContext } as unknown as Window & typeof globalThis);
    beeper.unlock();
    beeper.unlock();
    beeper.beep(2000);
    expect(AudioContext).toHaveBeenCalledTimes(1);
    expect(gain.connect).toHaveBeenCalledWith(context.destination);
    expect(oscillator.stop).toHaveBeenCalledWith(1.5);
  });

  it('ne fait rien sans Web Audio', () => {
    const beeper = createBeeper({} as Window & typeof globalThis);
    beeper.unlock();
    expect(() => beeper.beep(100)).not.toThrow();
  });
});
