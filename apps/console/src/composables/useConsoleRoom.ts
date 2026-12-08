import {
  PROTOCOL_VERSION,
  ackSchema,
  parseServerMessage,
  responses,
  type AccessibilityOptions,
  type Ack,
  type ClientMessageType,
  type GameState,
  type PublicPlayer,
  type ServerMessage,
} from '@capslock/protocol';
import { io } from 'socket.io-client';
import { onMounted, onUnmounted, ref } from 'vue';
import { buildGameState, toAck } from '../game/game-state';

const SERVER_TIMEOUT_MS = 5000;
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

export function useConsoleRoom() {
  const code = ref<string | null>(null);
  const players = ref<PublicPlayer[]>([]);
  const hostPlayerId = ref<string | null>(null);
  const devMode = ref(false);
  const error = ref('');
  const currentGame = ref<{ gameId: string; matchId: string } | null>(null);
  const accessibility = new Map<string, AccessibilityOptions>();
  const listeners = new Set<(message: ServerMessage) => void>();
  const locale = navigator.language.startsWith('en') ? 'en' : 'fr';

  const socket = io('/console', { autoConnect: false });

  async function send(type: ClientMessageType, payload: unknown): Promise<Ack<unknown>> {
    try {
      const raw: unknown = await socket
        .timeout(SERVER_TIMEOUT_MS)
        .emitWithAck('message', { v: PROTOCOL_VERSION, type, payload });
      return toAck(raw);
    } catch {
      return { ok: false, error: { code: 'timeout', message: "Le serveur n'a pas répondu." } };
    }
  }

  // Réglages de la console : la console envoie room:dev-mode comme la manette de l'hôte.
  async function setDevMode(enabled: boolean): Promise<void> {
    const ack = await send('room:dev-mode', { enabled });
    if (!ack.ok) error.value = ack.error.message;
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
    const ack = createAckSchema.safeParse(
      await socket.emitWithAck('message', {
        v: PROTOCOL_VERSION,
        type: 'room:create',
        payload: { locale },
      }),
    );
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
    const ack = resumeAckSchema.safeParse(
      await socket.emitWithAck('message', {
        v: PROTOCOL_VERSION,
        type: 'room:resume-console',
        payload: session,
      }),
    );
    if (!ack.success || !ack.data.ok) {
      sessionStorage.removeItem(CONSOLE_STORAGE_KEY);
      return false;
    }
    code.value = session.code;
    error.value = '';
    return true;
  }

  socket.on('connect', async () => {
    const session = storedSession();
    if (session && (await resumeRoom(session))) return;
    await createRoom();
  });

  socket.on('message', (raw: unknown) => {
    const parsed = parseServerMessage(raw);
    if (!parsed.ok) return;
    const { message } = parsed;
    if (message.type === 'room:state') {
      players.value = message.payload.players;
      hostPlayerId.value = message.payload.hostPlayerId;
      devMode.value = message.payload.devMode;
      if (message.payload.state !== 'in-game') currentGame.value = null;
    } else if (message.type === 'game:started') {
      currentGame.value = message.payload;
    } else if (message.type === 'room:accessibility') {
      accessibility.set(message.payload.playerId, message.payload.options);
    } else if (message.type === 'room:closed') {
      code.value = null;
      players.value = [];
      hostPlayerId.value = null;
      devMode.value = false;
      currentGame.value = null;
      accessibility.clear();
      sessionStorage.removeItem(CONSOLE_STORAGE_KEY);
      if (socket.connected) void createRoom();
    }
    for (const listener of listeners) listener(message);
  });

  onMounted(() => socket.connect());
  onUnmounted(() => socket.disconnect());

  return {
    code,
    players,
    hostPlayerId,
    devMode,
    error,
    currentGame,
    send,
    setDevMode,
    onServerMessage,
    gameState,
  };
}
