import { PROTOCOL_VERSION, ackSchema, responses } from '@capslock/protocol';
import { io } from 'socket.io-client';
import { onMounted, onUnmounted, ref } from 'vue';

const sessionAckSchema = ackSchema(responses['room:join']);
export const SESSION_STORAGE_KEY = 'capslock-session';

interface StoredSession {
  code: string;
  sessionToken: string;
}

function storedSession(): StoredSession | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(SESSION_STORAGE_KEY) ?? 'null') as unknown;
    const session = value as Partial<StoredSession> | null;
    return typeof session?.code === 'string' && typeof session.sessionToken === 'string'
      ? { code: session.code, sessionToken: session.sessionToken }
      : null;
  } catch {
    return null;
  }
}

export function useControllerRoom() {
  const playerId = ref<string | null>(null);
  const isHost = ref(false);
  const error = ref('');
  // Vrai quand un autre onglet a repris la session : cet onglet ne se reconnecte plus.
  const replaced = ref(false);

  const socket = io('/controller', { autoConnect: false });

  async function connected(): Promise<void> {
    if (socket.connected) return;
    socket.connect();
    await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
  }

  async function send(type: 'room:join' | 'room:resume', payload: object): Promise<boolean> {
    const ack = sessionAckSchema.safeParse(
      await socket.emitWithAck('message', { v: PROTOCOL_VERSION, type, payload }),
    );
    if (!ack.success) {
      error.value = 'Réponse du serveur illisible.';
      return false;
    }
    if (!ack.data.ok) {
      error.value = ack.data.error.message;
      return false;
    }
    playerId.value = ack.data.data.playerId;
    isHost.value = ack.data.data.isHost;
    error.value = '';
    const code = (payload as { code: string }).code;
    // sessionStorage survit à un rechargement de l'onglet, mais pas à sa fermeture.
    sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ code, sessionToken: ack.data.data.sessionToken }),
    );
    return true;
  }

  async function resume(session: StoredSession): Promise<boolean> {
    if (await send('room:resume', session)) return true;
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    return false;
  }

  async function join(code: string, nickname: string): Promise<boolean> {
    await connected();
    const session = storedSession();
    if (session?.code === code && (await resume(session))) return true;
    return send('room:join', {
      code,
      nickname,
      avatar: { type: 'preset', id: 'default' },
      simulated: false,
    });
  }

  socket.on('connect', () => {
    const session = storedSession();
    if (playerId.value !== null && session) void resume(session);
  });

  socket.on('disconnect', (reason) => {
    if (reason === 'io server disconnect') replaced.value = true;
  });

  // Un navigateur mobile coupe souvent la socket d'un onglet en arrière-plan.
  function onVisible(): void {
    if (document.visibilityState === 'visible' && !socket.connected && !replaced.value) {
      socket.connect();
    }
  }

  onMounted(() => document.addEventListener('visibilitychange', onVisible));
  onUnmounted(() => {
    document.removeEventListener('visibilitychange', onVisible);
    socket.disconnect();
  });

  return { playerId, isHost, error, replaced, join };
}
