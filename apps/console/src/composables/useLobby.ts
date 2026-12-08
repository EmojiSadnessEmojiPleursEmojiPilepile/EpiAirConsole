import { onMounted, onUnmounted, ref } from 'vue';
import type { ChatMessage, ClientMsg, GameId, ServerMsg } from '../types.ts';

export type Role = 'host' | 'player';

export function useLobby(role: Role) {
  const players = ref<string[]>([]);
  const messages = ref<ChatMessage[]>([]);
  const connected = ref(false);
  const joined = ref(false);
  const error = ref('');
  const game = ref<GameId | null>(null);

  let ws: WebSocket | null = null;
  let retryTimer: number | undefined;
  let closed = false;
  let lastName = ''; // pour se reconnecter automatiquement après une coupure

  function send(msg: ClientMsg): void {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }

  function connect(): void {
    const url = new URL('/ws', window.location.origin);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('role', role);

    ws = new WebSocket(url);

    ws.onopen = () => {
      connected.value = true;
      if (lastName) send({ type: 'join', name: lastName });
    };

    ws.onmessage = (e: MessageEvent<string>) => {
      const msg = JSON.parse(e.data) as ServerMsg;
      switch (msg.type) {
        case 'state':
          players.value = msg.players;
          messages.value = msg.messages;
          break;
        case 'players':
          players.value = msg.players;
          break;
        case 'message':
          messages.value = [...messages.value, msg.message].slice(-200);
          break;
        case 'joined':
          joined.value = true;
          error.value = '';
          break;
        case 'state':
          players.value = msg.players;
          messages.value = msg.messages;
          game.value = msg.game;
          break;
        case 'game':
          game.value = msg.game;
          break;
        case 'error':
          error.value = msg.error;
          if (!joined.value) lastName = '';
          break;
      }
    };

    ws.onclose = () => {
      connected.value = false;
      joined.value = false;
      if (!closed) retryTimer = window.setTimeout(connect, 1500);
    };
  }

  function startGame(id: GameId): void {
  send({ type: 'start', game: id });
  }

  function stopGame(): void {
    send({ type: 'stop' });
  }

  function join(name: string): void {
    lastName = name;
    send({ type: 'join', name });
  }

  function sendMessage(text: string): void {
    send({ type: 'message', text });
  }

  onMounted(connect);
  onUnmounted(() => {
    closed = true;
    window.clearTimeout(retryTimer);
    ws?.close();
  });

  return { players, messages, connected, joined, error, game, join, sendMessage, startGame, stopGame };
}
