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
    } else {
      error.value = ack.data.error.message;
    }
  }

  socket.on('connect', () => {
    if (code.value === null) void createRoom();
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
    }
  });

  onMounted(() => socket.connect());
  onUnmounted(() => socket.disconnect());

  return { code, players, hostPlayerId, error };
}
