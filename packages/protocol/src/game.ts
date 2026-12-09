import { z } from 'zod';
import {
  MAX_PLAYERS,
  accessibilityOptionsSchema,
  idSchema,
  layoutSchema,
  localeSchema,
  publicPlayerSchema,
} from './common.ts';
import { errorCodeSchema, protocolErrorSchema, type ProtocolError } from './errors.ts';
import { clientMessages, serverMessages } from './messages.ts';

export const GAME_PROTOCOL_VERSIONS = [1] as const;
// Version commune de sdk-screen.js et sdk-controller.js (ADR-0021).
export const SDK_VERSION = '0.1.0';
export const SDK_LOG_MAX_LENGTH = 2000;

const empty = z.object({});
const versionSchema = z.int().min(1);
const semverSchema = z.string().regex(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);

export const gameStateSchema = z.object({
  players: z.array(publicPlayerSchema).max(MAX_PLAYERS),
  hostPlayerId: idSchema.nullable(),
  locale: localeSchema,
  accessibility: z.object({
    room: accessibilityOptionsSchema,
    players: z.record(idSchema, accessibilityOptionsSchema),
  }),
  assetsUrl: z.string().min(1).max(500),
});
export type GameState = z.infer<typeof gameStateSchema>;

// Envoyé par window.parent, avant l'ouverture du port.
export const sdkHelloSchema = z.object({
  type: z.literal('sdk:hello'),
  payload: z.object({ protocol: versionSchema, sdkVersion: semverSchema }),
});

export const consoleHandshake = {
  'sdk:welcome': z.object({ protocol: versionSchema, state: gameStateSchema }),
  'sdk:incompatible': z.object({ supported: z.array(versionSchema).min(1) }),
} as const;

export const gameEvents = {
  'sdk:pong': empty,
  'sdk:log': z.object({
    level: z.enum(['info', 'warn', 'error']),
    message: z.string().max(SDK_LOG_MAX_LENGTH),
  }),
  'match:ready': empty,
  'player:private': clientMessages['game:private'],
  'player:haptics': clientMessages['game:haptics'],
  'turn:set': clientMessages['game:turn'],
  'match:pause': empty,
  'match:resume': empty,
  'match:crashed': clientMessages['game:crashed'],
} as const;

export const gameRequests = {
  'controller:set': clientMessages['game:set-controller'],
  'controller:state': clientMessages['game:component-state'],
  'match:end': clientMessages['game:end'],
  'achievement:unlock': clientMessages['game:achievement'],
} as const;

export const consoleEvents = {
  'sdk:ping': empty,
  'sdk:error': z.object({
    code: errorCodeSchema,
    about: z.string().max(64),
    message: z.string().max(500),
  }),
  'player:input': serverMessages['game:input'],
  'player:disconnected': serverMessages['room:player-disconnected'],
  'player:left': serverMessages['room:player-left'],
  'room:host-changed': serverMessages['room:host-changed'],
  'accessibility:changed': serverMessages['room:accessibility'],
  'match:paused': empty,
  'match:resumed': empty,
} as const;

export const consoleRequests = {
  'player:join': z.object({ player: publicPlayerSchema }),
  'player:resume': z.object({ player: publicPlayerSchema }),
} as const;

// Données de la réponse à chaque requête, par type de requête.
export const gameRequestResponses = {
  'controller:set': empty,
  'controller:state': empty,
  'match:end': empty,
  'achievement:unlock': empty,
} as const;

export const consoleRequestResponses = {
  'player:join': z.object({ accept: z.boolean(), layout: layoutSchema.optional() }),
  'player:resume': z.object({ layout: layoutSchema.optional() }),
} as const;

const requestIdSchema = z.int().min(0);

const typeSchema = z.string().max(64);
export const portEventSchema = z.object({ type: typeSchema, payload: z.unknown() });
export const portRequestSchema = z.object({
  id: requestIdSchema,
  type: typeSchema,
  payload: z.unknown(),
});
export const portResponseSchema = z.discriminatedUnion('ok', [
  z.object({ re: requestIdSchema, ok: z.literal(true), data: z.unknown() }),
  z.object({ re: requestIdSchema, ok: z.literal(false), error: protocolErrorSchema }),
]);

// L'ordre compte : une requête a aussi la forme d'un événement.
export const portEnvelopeSchema = z.union([portResponseSchema, portRequestSchema, portEventSchema]);

export type PortMessage =
  | { form: 'event'; type: string; payload: unknown }
  | { form: 'request'; id: number; type: string; payload: unknown }
  | { form: 'response'; re: number; ok: true; data: unknown }
  | { form: 'response'; re: number; ok: false; error: ProtocolError };

export type PortParseResult =
  { ok: true; message: PortMessage } | { ok: false; error: ProtocolError };

type Schemas = Record<string, z.ZodType>;

function parsePort(events: Schemas, requests: Schemas, raw: unknown): PortParseResult {
  const parsed = portEnvelopeSchema.safeParse(raw);
  if (!parsed.success) {
    return fail('invalid-message', 'Forme invalide : événement, requête ou réponse attendu.');
  }
  const data = parsed.data;
  if ('re' in data) {
    return { ok: true, message: { form: 'response', ...data } };
  }
  const isRequest = 'id' in data;
  const schemas = isRequest ? requests : events;
  const schema = Object.hasOwn(schemas, data.type) ? schemas[data.type] : undefined;
  if (!schema) {
    return fail('unknown-type', `Type inconnu ou mauvaise forme : ${data.type}.`);
  }
  const payload = schema.safeParse(data.payload);
  if (!payload.success) {
    return fail(
      'invalid-payload',
      `Contenu invalide pour ${data.type} : ${z.prettifyError(payload.error)}`,
    );
  }
  const message: PortMessage = isRequest
    ? { form: 'request', id: data.id, type: data.type, payload: payload.data }
    : { form: 'event', type: data.type, payload: payload.data };
  return { ok: true, message };
}

function fail(code: ProtocolError['code'], message: string): PortParseResult {
  return { ok: false, error: { code, message } };
}

export function parseGameMessage(raw: unknown): PortParseResult {
  return parsePort(gameEvents, gameRequests, raw);
}

export function parseConsoleMessage(raw: unknown): PortParseResult {
  return parsePort(consoleEvents, consoleRequests, raw);
}

export function isSupportedGameProtocol(version: number): boolean {
  return (GAME_PROTOCOL_VERSIONS as readonly number[]).includes(version);
}
