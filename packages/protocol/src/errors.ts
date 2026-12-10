import { z } from 'zod';

export const ERROR_CODES = [
  'protocol-version',
  'invalid-message',
  'unknown-type',
  'invalid-payload',
  'rate-limited',
  'unauthorized',
  'forbidden',
  'room-not-found',
  'room-full',
  'invalid-state',
  'nickname-rejected',
  'import-failed',
  'timeout',
  'internal',
] as const;

export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const protocolErrorSchema = z.object({
  code: errorCodeSchema,
  message: z.string().max(500),
});
export type ProtocolError = z.infer<typeof protocolErrorSchema>;

export function ackSchema<T extends z.ZodType>(data: T) {
  return z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), data }),
    z.object({ ok: z.literal(false), error: protocolErrorSchema }),
  ]);
}
export type Ack<T> = { ok: true; data: T } | { ok: false; error: ProtocolError };
