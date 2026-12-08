import { describe, expect, it } from 'vitest';
import { SIMULATED_INPUT_MESSAGE, simulatedInputSchema } from './simulator.ts';

describe('appui d’une manette simulée', () => {
  const press = { type: SIMULATED_INPUT_MESSAGE, playerId: 'p1', c: 'jump', k: 'down', time: 1000 };

  it('accepte un appui complet', () => {
    expect(simulatedInputSchema.safeParse(press).success).toBe(true);
  });

  it.each([
    { ...press, type: 'autre' },
    { ...press, k: 'tap' },
    { ...press, time: -1 },
    { type: SIMULATED_INPUT_MESSAGE },
  ])('refuse %j', (value) => {
    expect(simulatedInputSchema.safeParse(value).success).toBe(false);
  });
});
