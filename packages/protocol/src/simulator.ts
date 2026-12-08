import { z } from 'zod';
import { idSchema, inputEventSchema, slugSchema, timestampSchema } from './common.ts';

// Une manette simulée prévient la console de chaque appui : même horloge, latence exacte (ADR-0020).
export const SIMULATED_INPUT_MESSAGE = 'capslock:simulated-input';

export const simulatedInputSchema = z.object({
  type: z.literal(SIMULATED_INPUT_MESSAGE),
  playerId: idSchema,
  c: slugSchema,
  k: inputEventSchema,
  time: timestampSchema,
});
export type SimulatedInput = z.infer<typeof simulatedInputSchema>;
