import {
  NET_DURATION_MAX_MS,
  NET_PING_INTERVAL_MS,
  PROTOCOL_VERSION,
  ackSchema,
  parseServerMessage,
  responses,
  type AccessibilityOptions,
  type Ack,
  type ClientMessageType,
  type GameState,
  type PublicPlayer,
  type ServerPayload,
  type ServerMessage,
} from '@capslock/protocol';
import { io } from 'socket.io-client';
import { onMounted, onUnmounted, ref } from 'vue';
import type { Traffic } from '../devtools/message-log';
import { buildGameState, toAck } from '../game/game-state';
import { readLocalManifest } from '../game/local-game';

type RoomState = ServerPayload<'room:state'>['state'];
type Proposal = ServerPayload<'room:state'>['proposals'][number];

const SERVER_TIMEOUT_MS = 5000;
// L'import télécharge l'archive depuis GitHub : le serveur répond plus tard.
const IMPORT_TIMEOUT_MS = 60_000;
const createAckSchema = ackSchema(responses['room:create']);
const resumeAckSchema = ackSchema(responses['room:resume-console']);
export const CONSOLE_STORAGE_KEY = 'capslock-console';

interface ConsoleSession {
  code: string;
  consoleToken: string;
}

function storedSession(): ConsoleSession | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(CONSOLE_STORAGE_KEY) ?? 'null');
    return responses['room:create'].safeParse(value).data ?? null;
  } catch {
    return null;
  }
}

export interface ConsoleRoomOptions {
  // Journal du mode développeur : chaque message Socket.IO envoyé ou reçu.
  onTraffic?: (traffic: Traffic) => void;
}

export function useConsoleRoom({ onTraffic }: ConsoleRoomOptions = {}) {
  const code = ref<string | null>(null);
  const players = ref<PublicPlayer[]>([]);
  const hostPlayerId = ref<string | null>(null);
  const devMode = ref(false);
  const roomState = ref<RoomState>('lobby');
  const currentGameId = ref<string | null>(null);
  const proposals = ref<Proposal[]>([]);
  // Dernier aller-retour console ↔ serveur, en millisecondes (protocole temps réel, section 7).
  const rtt = ref<number | null>(null);
  let pingTimer: ReturnType<typeof setInterval> | undefined;
  const error = ref('');
  const currentGame = ref<ServerPayload<'game:started'> | null>(null);
  // Résultat du dernier import ou chargement de jeu local, affiché sur la console.
  const externalGame = ref<{ text: string; failed: boolean } | null>(null);
  const accessibility = new Map<string, AccessibilityOptions>();
  const listeners = new Set<(message: ServerMessage) => void>();
  const locale = navigator.language.startsWith('en') ? 'en' : 'fr';

  const socket = io('/console', { autoConnect: false });

  async function emit(type: ClientMessageType, payload: unknown, timeoutMs?: number) {
    onTraffic?.({ direction: 'out', type, payload });
    const sender = timeoutMs === undefined ? socket : socket.timeout(timeoutMs);
    const raw: unknown = await sender.emitWithAck('message', {
      v: PROTOCOL_VERSION,
      type,
      payload,
    });
    onTraffic?.({ direction: 'in', type, payload: raw, reply: true });
    return raw;
  }

  async function send(
    type: ClientMessageType,
    payload: unknown,
    timeoutMs = SERVER_TIMEOUT_MS,
  ): Promise<Ack<unknown>> {
    try {
      return toAck(await emit(type, payload, timeoutMs));
    } catch {
      return { ok: false, error: { code: 'timeout', message: "Le serveur n'a pas répondu." } };
    }
  }

  // Réglages de la console : la console envoie room:dev-mode comme la manette de l'hôte.
  async function setDevMode(enabled: boolean): Promise<void> {
    const ack = await send('room:dev-mode', { enabled });
    if (!ack.ok) error.value = ack.error.message;
  }

  async function importGame(url: string): Promise<void> {
    externalGame.value = { text: 'Import en cours…', failed: false };
    const ack = await send('game:import', { url }, IMPORT_TIMEOUT_MS);
    externalGame.value = ack.ok
      ? { text: 'Jeu importé et choisi.', failed: false }
      : { text: ack.error.message, failed: true };
  }

  async function loadLocalGame(url: string): Promise<void> {
    const local = await readLocalManifest(url);
    if (!local.ok) {
      externalGame.value = { text: local.message, failed: true };
      return;
    }
    const ack = await send('game:load-local', { url: local.url, manifest: local.manifest });
    externalGame.value = ack.ok
      ? { text: `Jeu local choisi : ${local.manifest.name.fr}.`, failed: false }
      : { text: ack.error.message, failed: true };
  }

  function onServerMessage(listener: (message: ServerMessage) => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function gameState(): GameState {
    return buildGameState({
      players: players.value,
      hostPlayerId: hostPlayerId.value,
      locale,
      accessibility: Object.fromEntries(accessibility),
    });
  }

  async function createRoom(): Promise<void> {
    const ack = createAckSchema.safeParse(await emit('room:create', { locale }));
    if (!ack.success) {
      error.value = 'Réponse du serveur illisible.';
    } else if (ack.data.ok) {
      code.value = ack.data.data.code;
      error.value = '';
      sessionStorage.setItem(CONSOLE_STORAGE_KEY, JSON.stringify(ack.data.data));
    } else {
      error.value = ack.data.error.message;
    }
  }

  // Après une coupure ou un rechargement, la console reprend son salon pendant le délai de grâce.
  async function resumeRoom(session: ConsoleSession): Promise<boolean> {
    const ack = resumeAckSchema.safeParse(await emit('room:resume-console', session));
    if (!ack.success || !ack.data.ok) {
      sessionStorage.removeItem(CONSOLE_STORAGE_KEY);
      return false;
    }
    code.value = session.code;
    error.value = '';
    return true;
  }

  function ping(): void {
    const payload =
      rtt.value === null ? { clientTime: Date.now() } : { clientTime: Date.now(), rtt: rtt.value };
    onTraffic?.({ direction: 'out', type: 'net:ping', payload });
    socket.emit('message', { v: PROTOCOL_VERSION, type: 'net:ping', payload });
  }

  socket.on('disconnect', () => clearInterval(pingTimer));

  socket.on('connect', async () => {
    clearInterval(pingTimer);
    pingTimer = setInterval(ping, NET_PING_INTERVAL_MS);
    const session = storedSession();
    if (session && (await resumeRoom(session))) return;
    await createRoom();
  });

  socket.on('message', (raw: unknown) => {
    const parsed = parseServerMessage(raw);
    const type = parsed.ok ? parsed.message.type : 'invalide';
    onTraffic?.({ direction: 'in', type, payload: parsed.ok ? parsed.message.payload : raw });
    if (!parsed.ok) return;
    const { message } = parsed;
    if (message.type === 'room:state') {
      players.value = message.payload.players;
      hostPlayerId.value = message.payload.hostPlayerId;
      devMode.value = message.payload.devMode;
      roomState.value = message.payload.state;
      currentGameId.value = message.payload.currentGameId;
      proposals.value = message.payload.proposals;
      if (message.payload.state !== 'in-game') currentGame.value = null;
    } else if (message.type === 'game:started') {
      currentGame.value = message.payload;
    } else if (message.type === 'game:local-requested') {
      void loadLocalGame(message.payload.url);
    } else if (message.type === 'net:pong') {
      const measured = Date.now() - message.payload.clientTime;
      rtt.value = Math.min(NET_DURATION_MAX_MS, Math.max(0, measured));
    } else if (message.type === 'room:accessibility') {
      accessibility.set(message.payload.playerId, message.payload.options);
    } else if (message.type === 'room:closed') {
      code.value = null;
      players.value = [];
      hostPlayerId.value = null;
      devMode.value = false;
      roomState.value = 'lobby';
      currentGameId.value = null;
      proposals.value = [];
      currentGame.value = null;
      accessibility.clear();
      sessionStorage.removeItem(CONSOLE_STORAGE_KEY);
      if (socket.connected) void createRoom();
    }
    for (const listener of listeners) listener(message);
  });

  onMounted(() => socket.connect());
  onUnmounted(() => {
    clearInterval(pingTimer);
    socket.disconnect();
  });

  return {
    code,
    players,
    hostPlayerId,
    devMode,
    roomState,
    currentGameId,
    proposals,
    rtt,
    error,
    currentGame,
    externalGame,
    send,
    setDevMode,
    importGame,
    loadLocalGame,
    onServerMessage,
    gameState,
  };
}
