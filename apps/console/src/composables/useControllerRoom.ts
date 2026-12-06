import { PROTOCOL_VERSION, ackSchema, responses } from '@capslock/protocol';
import { io } from 'socket.io-client';
import { onUnmounted, ref } from 'vue';

const joinAckSchema = ackSchema(responses['room:join']);
export const SESSION_STORAGE_KEY = 'capslock-session';

export function useControllerRoom() {
  const playerId = ref<string | null>(null);
  const isHost = ref(false);
  const error = ref('');

  const socket = io('/controller', { autoConnect: false });

  async function join(code: string, nickname: string): Promise<boolean> {
    if (!socket.connected) {
      socket.connect();
      await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
    }
    const ack = joinAckSchema.safeParse(
      await socket.emitWithAck('message', {
        v: PROTOCOL_VERSION,
        type: 'room:join',
        payload: { code, nickname, avatar: { type: 'preset', id: 'default' }, simulated: false },
      }),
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
    // sessionStorage survit à un rechargement de l'onglet : le jeton servira à room:resume.
    sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ code, sessionToken: ack.data.data.sessionToken }),
    );
    return true;
  }

  onUnmounted(() => socket.disconnect());

  return { playerId, isHost, error, join };
}
