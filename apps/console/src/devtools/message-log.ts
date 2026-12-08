import { ref, shallowRef } from 'vue';

// Journal du mode développeur (CONTROLLERS_AND_SDK.md, section 12.2).
export type LogLayer = 'socket' | 'game';
export type LogDirection = 'in' | 'out';

// Un message vu par la console : `in` = reçu, `out` = envoyé. `reply` marque une réponse (ack).
export interface Traffic {
  direction: LogDirection;
  type: string;
  payload: unknown;
  reply?: boolean;
}

export interface LogEntry extends Required<Traffic> {
  id: number;
  time: number;
  layer: LogLayer;
  players: string[];
  continuous: boolean;
}

export const LOG_MAX_ENTRIES = 500;
export const ALL_PLAYERS = 'all';
export const HIDDEN_VALUE = '[masqué]';

// Les jetons donnent accès à un salon : ils ne s'affichent pas et ne s'exportent pas.
const SECRET_KEYS = new Set(['consoleToken', 'sessionToken']);
const CONTINUOUS_EVENTS = new Set(['move', 'stroke']);
const HEARTBEATS = new Set(['net:ping', 'net:pong', 'sdk:ping', 'sdk:pong']);
const INPUTS = new Set(['game:input', 'player:input']);

export function hideSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(hideSecrets);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SECRET_KEYS.has(key) ? HIDDEN_VALUE : hideSecrets(item),
    ]),
  );
}

// Joueurs concernés : `playerId`, `player.playerId` ou `target` (liste d'identifiants ou « all »).
export function playersOf(payload: unknown): string[] {
  if (typeof payload !== 'object' || payload === null) return [];
  const fields = payload as Record<string, unknown>;
  if (typeof fields.playerId === 'string') return [fields.playerId];
  const player = fields.player as Record<string, unknown> | undefined;
  if (typeof player?.playerId === 'string') return [player.playerId];
  if (fields.target === ALL_PLAYERS) return [ALL_PLAYERS];
  if (Array.isArray(fields.target)) {
    return fields.target.filter((id): id is string => typeof id === 'string');
  }
  return [];
}

// Entrées continues : joystick, inclinaison, zone tactile, traits de dessin et battements de cœur.
export function isContinuous(type: string, payload: unknown): boolean {
  if (HEARTBEATS.has(type)) return true;
  if (!INPUTS.has(type) || typeof payload !== 'object' || payload === null) return false;
  return CONTINUOUS_EVENTS.has(String((payload as Record<string, unknown>).k));
}

export interface LogFilter {
  type: string | null;
  player: string | null;
  hideContinuous: boolean;
}

export function filterEntries(entries: readonly LogEntry[], filter: LogFilter): LogEntry[] {
  return entries.filter(
    (entry) =>
      (filter.type === null || entry.type === filter.type) &&
      (filter.player === null ||
        entry.players.includes(filter.player) ||
        entry.players.includes(ALL_PLAYERS)) &&
      !(filter.hideContinuous && entry.continuous),
  );
}

export function exportEntries(entries: readonly LogEntry[]): string {
  const lines = entries.map((entry) => ({
    time: new Date(entry.time).toISOString(),
    layer: entry.layer,
    direction: entry.direction,
    players: entry.players,
    type: entry.type,
    reply: entry.reply,
    payload: entry.payload,
  }));
  return JSON.stringify(lines, null, 2);
}

export function useMessageLog(now: () => number = Date.now) {
  const entries = shallowRef<LogEntry[]>([]);
  const paused = ref(false);
  let nextId = 0;

  function record(layer: LogLayer, traffic: Traffic): void {
    if (paused.value) return;
    const payload = hideSecrets(traffic.payload);
    const entry: LogEntry = {
      id: nextId++,
      time: now(),
      layer,
      direction: traffic.direction,
      type: traffic.type,
      payload,
      reply: traffic.reply ?? false,
      players: playersOf(payload),
      continuous: isContinuous(traffic.type, payload),
    };
    entries.value = [...entries.value.slice(1 - LOG_MAX_ENTRIES), entry];
  }

  function clear(): void {
    entries.value = [];
  }

  return { entries, paused, record, clear };
}

export type MessageLog = ReturnType<typeof useMessageLog>;

const DIRECTIONS: Record<LogLayer, Record<LogDirection, string>> = {
  socket: { in: 'Serveur → console', out: 'Console → serveur' },
  game: { in: 'Jeu → console', out: 'Console → jeu' },
};

export function directionLabel(entry: Pick<LogEntry, 'layer' | 'direction'>): string {
  return DIRECTIONS[entry.layer][entry.direction];
}

// Heure locale à la milliseconde : 14:03:07.042.
export function formatTime(time: number): string {
  const date = new Date(time);
  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}
