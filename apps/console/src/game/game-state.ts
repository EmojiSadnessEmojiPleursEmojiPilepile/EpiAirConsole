import {
  protocolErrorSchema,
  type AccessibilityOptions,
  type Ack,
  type GameState,
  type PublicPlayer,
} from '@capslock/protocol';

export const ASSETS_URL = '/assets/bank/';

// Toutes les options désactivées : le joueur ne les a pas encore choisies sur sa manette.
export const DEFAULT_ACCESSIBILITY: AccessibilityOptions = {
  colorblindMode: 'none',
  textSize: 'normal',
  slowMode: false,
  soundCaptions: false,
  noFlashing: false,
  noVibration: false,
};

export function buildGameState(room: {
  players: readonly PublicPlayer[];
  hostPlayerId: string | null;
  locale: GameState['locale'];
  accessibility: Readonly<Record<string, AccessibilityOptions>>;
}): GameState {
  const players = Object.fromEntries(
    room.players.map(({ playerId }) => [
      playerId,
      room.accessibility[playerId] ?? DEFAULT_ACCESSIBILITY,
    ]),
  );
  const state: GameState = {
    players: [...room.players],
    hostPlayerId: room.hostPlayerId,
    locale: room.locale,
    accessibility: { room: DEFAULT_ACCESSIBILITY, players },
    assetsUrl: ASSETS_URL,
  };
  // Les joueurs viennent d'objets réactifs de Vue (des Proxy) : postMessage ne sait pas les copier.
  return JSON.parse(JSON.stringify(state)) as GameState;
}

export function toAck(raw: unknown): Ack<unknown> {
  const value = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  if (value.ok === true) return { ok: true, data: value.data ?? {} };
  const error = protocolErrorSchema.safeParse(value.error);
  return {
    ok: false,
    error: error.success
      ? error.data
      : { code: 'internal', message: 'Réponse du serveur illisible.' },
  };
}
