import { z } from 'zod';
import type { ProtocolError } from './errors.ts';
import {
  clientMessages,
  serverMessages,
  type ClientMessageType,
  type ClientPayload,
  type ServerMessageType,
  type ServerPayload,
} from './messages.ts';

export const PROTOCOL_VERSION = 1;

export const envelopeSchema = z.object({
  v: z.int(),
  type: z.string().max(64),
  payload: z.unknown(),
});

export type ClientMessage = {
  [T in ClientMessageType]: { v: typeof PROTOCOL_VERSION; type: T; payload: ClientPayload<T> };
}[ClientMessageType];

export type ServerMessage = {
  [T in ServerMessageType]: { v: typeof PROTOCOL_VERSION; type: T; payload: ServerPayload<T> };
}[ServerMessageType];

export type ParseResult<M> = { ok: true; message: M } | { ok: false; error: ProtocolError };

function parseWith<M>(schemas: Record<string, z.ZodType>, raw: unknown): ParseResult<M> {
  const envelope = envelopeSchema.safeParse(raw);
  if (!envelope.success) {
    return fail('invalid-message', 'Enveloppe invalide : { v, type, payload } attendu.');
  }
  const { v, type, payload } = envelope.data;
  if (v !== PROTOCOL_VERSION) {
    return fail('protocol-version', `Version ${v} inconnue : ${PROTOCOL_VERSION} attendue.`);
  }
  const schema = Object.hasOwn(schemas, type) ? schemas[type] : undefined;
  if (!schema) {
    return fail('unknown-type', `Type de message inconnu : ${type}.`);
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return fail(
      'invalid-payload',
      `Contenu invalide pour ${type} : ${z.prettifyError(parsed.error)}`,
    );
  }
  return { ok: true, message: { v, type, payload: parsed.data } as M };
}

function fail(code: ProtocolError['code'], message: string): { ok: false; error: ProtocolError } {
  return { ok: false, error: { code, message } };
}

export function parseClientMessage(raw: unknown): ParseResult<ClientMessage> {
  return parseWith(clientMessages, raw);
}

export function parseServerMessage(raw: unknown): ParseResult<ServerMessage> {
  return parseWith(serverMessages, raw);
}
