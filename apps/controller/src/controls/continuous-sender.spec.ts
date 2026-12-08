import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  JOYSTICK_THRESHOLD,
  MAX_SENDS_PER_SECOND,
  createContinuousSender,
} from './continuous-sender';

const INTERVAL = 1000 / MAX_SENDS_PER_SECOND;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(threshold = JOYSTICK_THRESHOLD) {
  const sent: [number, number][] = [];
  const times: number[] = [];
  const sender = createContinuousSender(
    (value) => {
      sent.push(value);
      times.push(Date.now());
    },
    {
      threshold,
      now: () => Date.now(),
    },
  );
  return { sent, times, sender };
}

describe('envoi des valeurs continues', () => {
  it('envoie la première valeur tout de suite, arrondie au centième', () => {
    const { sent, sender } = setup();
    sender.update([0.123, -0.456]);
    expect(sent).toEqual([[0.12, -0.46]]);
  });

  it('ignore un changement de 0,05 ou moins', () => {
    const { sent, sender } = setup();
    sender.update([0.5, 0.5]);
    vi.advanceTimersByTime(INTERVAL);
    sender.update([0.55, 0.47]);
    expect(sent).toEqual([[0.5, 0.5]]);
  });

  it('envoie au plus 30 valeurs par seconde, en gardant la dernière', () => {
    const { sent, times, sender } = setup();
    for (let step = 0; step < 100; step++) {
      sender.update([Math.sin(step), Math.cos(step)]);
      vi.advanceTimersByTime(10);
    }
    vi.advanceTimersByTime(INTERVAL);
    const gaps = times.slice(1).map((time, index) => time - times[index]!);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(Math.floor(INTERVAL));
    expect(sent.at(-1)).toEqual([
      Math.round(Math.sin(99) * 100) / 100,
      Math.round(Math.cos(99) * 100) / 100,
    ]);
  });

  it('envoie la valeur en attente à la fin du geste', () => {
    const { sent, sender } = setup();
    sender.update([0, 0.2]);
    sender.update([0, 0.9]);
    sender.flush();
    sender.flush();
    expect(sent).toEqual([
      [0, 0.2],
      [0, 0.9],
    ]);
  });

  it('oublie la valeur en attente après une remise à zéro', () => {
    const { sent, sender } = setup();
    sender.update([0, 0.2]);
    sender.update([0, 0.9]);
    sender.reset([0, 0]);
    vi.advanceTimersByTime(INTERVAL);
    sender.update([0.03, 0]);
    expect(sent).toEqual([[0, 0.2]]);
  });
});
