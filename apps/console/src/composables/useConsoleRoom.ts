import {
  PROTOCOL_VERSION,
  ackSchema,
  parseServerMessage,
  responses,
  type PublicPlayer,
} from '@capslock/protocol';
import { io } from 'socket.io-client';
import { onMounted, onUnmounted, ref } from 'vue';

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
  const error = ref('');

  const socket = io('/console', { autoConnect: false });

  async function createRoom(): Promise<void> {
    const locale = navigator.language.startsWith('en') ? 'en' : 'fr';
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
    } else if (message.type === 'room:closed') {
      code.value = null;
      players.value = [];
      hostPlayerId.value = null;
      sessionStorage.removeItem(CONSOLE_STORAGE_KEY);
      if (socket.connected) void createRoom();
    }
  });

  onMounted(() => socket.connect());
  onUnmounted(() => socket.disconnect());

  return { code, players, hostPlayerId, error };
}
