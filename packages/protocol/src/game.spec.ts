import { describe, expect, it } from 'vitest';
import {
  GAME_PROTOCOL_VERSIONS,
  consoleEvents,
  consoleHandshake,
  consoleRequestResponses,
  consoleRequests,
  gameEvents,
  gameRequestResponses,
  gameRequests,
  isSupportedGameProtocol,
  parseConsoleMessage,
  parseGameMessage,
  sdkHelloSchema,
} from './game.ts';

const player = {
  playerId: 'p1',
  nickname: 'Zoé',
  avatar: { type: 'preset', id: 'robot-01' },
  color: 0,

  shape: 0,
  status: 'connected',
  simulated: false,
};
const options = {
  colorblindMode: 'none',
  textSize: 'normal',
  slowMode: false,
  soundCaptions: false,
  noFlashing: false,
  noVibration: false,
  gestureButtons: false,
};
const layout = {
  id: 'main',
  portrait: { columns: 1, rows: 1, positions: { jump: { x: 0, y: 0, w: 1, h: 1 } } },
  components: [{ id: 'jump', kind: 'button', label: { fr: 'Sauter', en: 'Jump' } }],
};
const state = {
  players: [player],
  hostPlayerId: 'p1',
  locale: 'fr',
  accessibility: { room: options, players: { p1: options } },
  assetsUrl: '/assets/',
};

type Fixture = { valid: unknown; invalid: unknown };
type Schemas = Record<string, { safeParse: (v: unknown) => { success: boolean } }>;

function checkFixtures(schemas: Schemas, fixtures: Record<string, Fixture>) {
  it('a un exemple pour chaque type', () => {
    expect(Object.keys(fixtures).sort()).toEqual(Object.keys(schemas).sort());
  });

  for (const [type, { valid, invalid }] of Object.entries(fixtures)) {
    it(`accepte un ${type} valide et refuse un ${type} invalide`, () => {
      expect(schemas[type]?.safeParse(valid).success).toBe(true);
      expect(schemas[type]?.safeParse(invalid).success).toBe(false);
    });
  }
}

describe('poignée de main', () => {
  it('sdk:hello contient protocol et sdkVersion', () => {
    const hello = { type: 'sdk:hello', payload: { protocol: 1, sdkVersion: '1.0.0' } };
    expect(sdkHelloSchema.safeParse(hello).success).toBe(true);
    expect(sdkHelloSchema.safeParse({ ...hello, payload: { protocol: 1 } }).success).toBe(false);
    expect(
      sdkHelloSchema.safeParse({ ...hello, payload: { protocol: 1, sdkVersion: 'v1' } }).success,
    ).toBe(false);
  });

  checkFixtures(consoleHandshake, {
    'sdk:welcome': { valid: { protocol: 1, state }, invalid: { protocol: 1, state: {} } },
    'sdk:incompatible': { valid: { supported: [1] }, invalid: { supported: [] } },
  });
});

describe('versions acceptées', () => {
  it('accepte la version 1 et refuse les autres', () => {
    expect(GAME_PROTOCOL_VERSIONS).toEqual([1]);
    expect(isSupportedGameProtocol(1)).toBe(true);
    expect(isSupportedGameProtocol(2)).toBe(false);
  });
});

describe('événements du jeu', () => {
  checkFixtures(gameEvents, {
    'sdk:pong': { valid: {}, invalid: null },
    'sdk:log': {
      valid: { level: 'error', message: 'TypeError' },
      invalid: { level: 'debug', message: 'x' },
    },
    'match:ready': { valid: {}, invalid: 1 },
    'player:private': {
      valid: { playerId: 'p1', component: 'hand', value: [] },
      invalid: { component: 'hand' },
    },
    'player:haptics': {
      valid: { playerId: 'p1', pattern: [100] },
      invalid: { playerId: 'p1', pattern: [-1] },
    },
    'turn:set': { valid: { playerId: 'p1' }, invalid: {} },
    'match:pause': { valid: {}, invalid: 'pause' },
    'match:resume': { valid: {}, invalid: [] },
    'match:crashed': { valid: { reason: 'boucle' }, invalid: {} },
  });
});

describe('requêtes du jeu', () => {
  checkFixtures(gameRequests, {
    'controller:set': { valid: { target: ['p1'], layout }, invalid: { target: 'p1', layout } },
    'controller:state': {
      valid: { target: 'all', component: 'jump', state: 'disabled' },
      invalid: { target: 'all', component: 'jump' },
    },
    'match:end': {
      valid: { results: [{ playerId: 'p1', score: 3, rank: 1 }] },
      invalid: { results: [{ playerId: 'p1', score: 1.5, rank: 1 }] },
    },
    'achievement:unlock': {
      valid: { playerId: 'p1', achievementId: 'first-blood' },
      invalid: { playerId: 'p1', achievementId: 'First Blood' },
    },
  });

  checkFixtures(gameRequestResponses, {
    'controller:set': { valid: {}, invalid: null },
    'controller:state': { valid: {}, invalid: null },
    'match:end': { valid: {}, invalid: 'ok' },
    'achievement:unlock': { valid: {}, invalid: 0 },
  });
});

describe('événements de la console', () => {
  checkFixtures(consoleEvents, {
    'sdk:ping': { valid: {}, invalid: null },
    'sdk:error': {
      valid: { code: 'rate-limited', about: 'player:haptics', message: 'Trop de messages.' },
      invalid: { code: 'rate-limited', message: 'Trop de messages.' },
    },
    'player:input': {
      valid: { playerId: 'p1', c: 'jump', k: 'down', t: 10 },
      invalid: { playerId: 'p1', c: 'jump', k: 'down' },
    },
    'player:disconnected': { valid: { playerId: 'p1' }, invalid: { playerId: '' } },
    'player:left': {
      valid: { playerId: 'p1', reason: 'timeout' },
      invalid: { playerId: 'p1', reason: 'gone' },
    },
    'room:host-changed': { valid: { hostPlayerId: 'p2' }, invalid: {} },
    'accessibility:changed': {
      valid: { playerId: 'p1', options },
      invalid: { playerId: 'p1', options: { ...options, slowMode: 'yes' } },
    },
    'match:paused': { valid: {}, invalid: null },
    'match:resumed': { valid: {}, invalid: false },
  });
});

describe('requêtes de la console', () => {
  checkFixtures(consoleRequests, {
    'player:join': { valid: { player }, invalid: { player: { ...player, nickname: '' } } },
    'player:resume': { valid: { player }, invalid: {} },
  });

  checkFixtures(consoleRequestResponses, {
    'player:join': { valid: { accept: true, layout }, invalid: { layout } },
    'player:resume': { valid: {}, invalid: { layout: { id: 'main' } } },
  });
});

describe('parseGameMessage', () => {
  it('reconnaît un événement, une requête et une réponse', () => {
    expect(parseGameMessage({ type: 'match:ready', payload: {} })).toEqual({
      ok: true,
      message: { form: 'event', type: 'match:ready', payload: {} },
    });
    const request = parseGameMessage({
      id: 4,
      type: 'achievement:unlock',
      payload: { playerId: 'p1', achievementId: 'win' },
    });
    expect(request.ok && request.message.form).toBe('request');
    expect(parseGameMessage({ re: 2, ok: true, data: { accept: false } })).toEqual({
      ok: true,
      message: { form: 'response', re: 2, ok: true, data: { accept: false } },
    });
    const failed = parseGameMessage({
      re: 3,
      ok: false,
      error: { code: 'timeout', message: 'Trop tard.' },
    });
    expect(failed.ok && failed.message.form).toBe('response');
  });

  it('refuse un message mal formé', () => {
    const result = parseGameMessage({ payload: {} });
    expect(!result.ok && result.error.code).toBe('invalid-message');
  });

  it('refuse une requête envoyée comme un événement', () => {
    const result = parseGameMessage({ type: 'match:end', payload: { results: [] } });
    expect(!result.ok && result.error.code).toBe('unknown-type');
  });

  it('refuse une entrée envoyée par le jeu au nom d’un joueur', () => {
    const result = parseGameMessage({
      type: 'player:input',
      payload: { playerId: 'p1', c: 'jump', k: 'down', t: 1 },
    });
    expect(!result.ok && result.error.code).toBe('unknown-type');
  });

  it('refuse un payload invalide', () => {
    const result = parseGameMessage({ type: 'sdk:log', payload: { level: 'loud' } });
    expect(!result.ok && result.error.code).toBe('invalid-payload');
  });
});

describe('parseConsoleMessage', () => {
  it('accepte une requête player:join de la console', () => {
    const result = parseConsoleMessage({ id: 0, type: 'player:join', payload: { player } });
    expect(result.ok && result.message.form).toBe('request');
  });

  it('refuse un message réservé au jeu', () => {
    const result = parseConsoleMessage({ type: 'match:ready', payload: {} });
    expect(!result.ok && result.error.code).toBe('unknown-type');
  });
});
