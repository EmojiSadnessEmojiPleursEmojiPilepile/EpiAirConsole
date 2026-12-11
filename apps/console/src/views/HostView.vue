<script setup lang="ts">
import { SIMULATED_INPUT_MESSAGE, simulatedInputSchema } from '@capslock/protocol';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import QrcodeVue from 'qrcode.vue';
import DevPanel from '../components/DevPanel.vue';
import ExternalGames from '../components/ExternalGames.vue';
import GameFrame from '../components/GameFrame.vue';
import LatencyPanel from '../components/LatencyPanel.vue';
import LobbyGames from '../components/LobbyGames.vue';
import MessageList from '../components/MessageList.vue';
import MessageLog from '../components/MessageLog.vue';
import QuitMatch from '../components/QuitMatch.vue';
import { useConsoleRoom } from '../composables/useConsoleRoom';
import { useLatency } from '../devtools/latency';
import { useMessageLog, type LogLayer, type Traffic } from '../devtools/message-log';
import { useLobby } from '../composables/useLobby';
import { avatarSrcset } from '../avatar';
import { controllerJoinUrl } from '../join-url';
import type { DisplayedMessage } from '../types';

const MESSAGE_HISTORY_LENGTH = 200;

const { messages, connected } = useLobby('host');
const {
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
} = useConsoleRoom({ onTraffic: (traffic) => record('socket', traffic) });

// Le journal n'enregistre qu'en mode développeur.
const log = useMessageLog();
const { entries: logEntries, paused: logPaused } = log;
function record(layer: LogLayer, traffic: Traffic): void {
  if (!devMode.value) return;
  log.record(layer, traffic);
  // Remise de player:input au jeu : fin de la mesure exacte d'une manette simulée.
  if (layer === 'game' && traffic.direction === 'out' && traffic.type === 'player:input') {
    const { playerId, c, k } = traffic.payload as { playerId: string; c: string; k: string };
    latency.delivered(playerId, c, k);
  }
}

// Latence de chaque joueur, en mode développeur.
const latency = useLatency();
const { latencies } = latency;
onServerMessage((message) => {
  if (message.type !== 'net:latency' || !devMode.value) return;
  const { playerId, rtt: playerRtt, serverMs } = message.payload;
  latency.estimated(playerId, playerRtt, serverMs, rtt.value ?? 0);
});
watch(players, (current) => {
  for (const playerId of Object.keys(latencies.value)) {
    if (!current.some((player) => player.playerId === playerId)) latency.forget(playerId);
  }
});

// Appuis des manettes simulées : seulement depuis les iframes du simulateur, de même origine.
function onWindowMessage(event: MessageEvent): void {
  if (!devMode.value || event.origin !== window.location.origin) return;
  if ((event.data as { type?: unknown } | null)?.type !== SIMULATED_INPUT_MESSAGE) return;
  const frames = document.querySelectorAll<HTMLIFrameElement>('iframe.simulated-controller');
  if (![...frames].some((frame) => frame.contentWindow === event.source)) return;
  const press = simulatedInputSchema.safeParse(event.data);
  if (press.success)
    latency.pressed(press.data.playerId, press.data.c, press.data.k, press.data.time);
}
onMounted(() => window.addEventListener('message', onWindowMessage));
onUnmounted(() => window.removeEventListener('message', onWindowMessage));

// Le panneau « Messages » montre le prototype ws et le chat du salon, dans l'ordre d'arrivée.
const shownMessages = ref<DisplayedMessage[]>([]);
const seenWsMessages = new Set<number>();
function show(message: DisplayedMessage): void {
  shownMessages.value = [...shownMessages.value, message].slice(-MESSAGE_HISTORY_LENGTH);
}
watch(
  messages,
  (list, previous) => {
    // Liste plus courte : le serveur a redémarré et ses numéros repartent de zéro.
    if (list.length < (previous?.length ?? 0)) seenWsMessages.clear();
    for (const message of list) {
      if (seenWsMessages.has(message.id)) continue;
      seenWsMessages.add(message.id);
      show(message);
    }
  },
  { immediate: true },
);
onServerMessage((message) => {
  if (message.type !== 'chat:message') return;
  const author = players.value.find((p) => p.playerId === message.payload.playerId);
  if (!author) return;
  show({
    id: message.payload.messageId,
    name: author.nickname,
    text: message.payload.text,
    avatar: { shape: author.shape, color: author.color },
  });
});

// L'iframe part tout de suite, sans attendre le room:state du serveur.
function onGameStopped(reason: string): void {
  console.warn(`[jeu] arrêté : ${reason}`);
  currentGame.value = null;
}

// Deux groupes de 4 chiffres : plus facile à lire et à dicter.
const displayCode = computed(() =>
  code.value ? code.value.replace(/^(\d{4})(\d{4})$/, '$1 $2') : '',
);

const joinUrl = computed(() =>
  controllerJoinUrl({
    location: window.location,
    code: code.value,
    configuredHost: import.meta.env.VITE_HOST_IP,
    serverUrl: import.meta.env.VITE_SERVER_URL,
  }),
);
</script>

<template>
  <main class="host" :class="{ dev: devMode }">
    <section class="left">
      <h1>Lobby</h1>
      <template v-if="displayCode">
        <p class="muted">Code du salon</p>
        <p class="code">{{ displayCode }}</p>
      </template>
      <p v-else-if="error" class="error">{{ error }}</p>
      <div class="qr"><QrcodeVue :value="joinUrl" :size="240" level="M" /></div>
      <p class="muted">Scanne pour rejoindre</p>
      <p class="url">{{ joinUrl }}</p>

      <h2>
        Joueurs ({{ players.length }})
        <span v-if="!connected" class="error">— serveur injoignable</span>
      </h2>
      <div class="chips">
        <span v-for="p in players" :key="p.playerId" class="chip">
          <img class="chip-avatar" alt="" :srcset="avatarSrcset(p.shape, p.color)" />
          {{ p.nickname }}<span v-if="p.playerId === hostPlayerId"> (hôte)</span>
          <span v-if="p.simulated" class="badge">Simulée</span>
        </span>
      </div>
      <QuitMatch :state="roomState" :send="send" />

      <h2>Réglages</h2>
      <label class="setting" for="dev-mode-setting">
        <input
          id="dev-mode-setting"
          type="checkbox"
          :checked="devMode"
          @change="setDevMode(($event.target as HTMLInputElement).checked)"
        />
        Mode développeur
      </label>
      <ExternalGames
        :state="roomState"
        :dev-mode="devMode"
        :message="externalGame"
        @import="importGame"
        @load-local="loadLocalGame"
      />
    </section>

    <section class="right">
      <LobbyGames
        v-if="roomState !== 'in-game'"
        :players="players"
        :current-game-id="currentGameId"
        :proposals="proposals"
      />
      <h2>Messages</h2>
      <MessageList :messages="shownMessages" big />
    </section>

    <!-- Le simulateur reste visible pendant la partie : colonne fixe à droite, au-dessus du jeu. -->
    <aside v-if="devMode" class="dev-aside">
      <DevPanel :code="code" />
      <LatencyPanel :players="players" :latencies="latencies" />
      <MessageLog
        :entries="logEntries"
        :players="players"
        :paused="logPaused"
        :code="code"
        @pause="logPaused = $event"
        @clear="log.clear"
      />
    </aside>

    <GameFrame
      v-if="currentGame"
      :key="currentGame.matchId"
      :url="currentGame.url"
      :source="currentGame.source"
      :send="send"
      :state="gameState"
      :subscribe="onServerMessage"
      @traffic="record('game', $event)"
      @stopped="onGameStopped"
    />
  </main>
</template>

<style scoped>
.host {
  display: flex;
  gap: 24px;
  height: 100vh;
  padding: 16px;
  box-sizing: border-box;
}
.left {
  width: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.right {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
h1 {
  font-size: 32px;
  margin: 0 0 16px;
}
h2 {
  font-size: 18px;
  margin: 24px 0 8px;
}
.right h2:first-child {
  margin-top: 0;
}
.code {
  font-size: 40px;
  font-weight: bold;
  letter-spacing: 4px;
  margin: 0 0 16px;
}
.qr {
  background: #fff;
  padding: 16px;
  border-radius: 12px;
  line-height: 0;
}
.url {
  color: #6ea8ff;
  font-size: 12px;
  word-break: break-all;
  text-align: center;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}
.badge {
  margin-left: 6px;
  padding: 2px 8px;
  border-radius: 8px;
  background: #ffb347;
  color: #1a1a1a;
  font-size: 12px;
  font-weight: bold;
}
.setting {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}
.setting input {
  width: 24px;
  height: 24px;
}
.right {
  overflow-y: auto;
}
.host.dev {
  padding-right: 356px;
}
.dev-aside {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 2;
  width: 340px;
  padding: 16px;
  overflow-y: auto;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 24px;
  background: #14182c;
}
.host.dev :deep(.game-frame) {
  width: calc(100% - 340px);
}
.chip {
  display: flex;
  align-items: center;
  gap: 6px;
  background: #23294a;
  padding: 6px 12px 6px 6px;
  border-radius: 16px;
}
.chip-avatar {
  width: 28px;
  height: 28px;
}
</style>
