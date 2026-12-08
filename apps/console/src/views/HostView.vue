<script setup lang="ts">
import { computed } from 'vue';
import QrcodeVue from 'qrcode.vue';
import DevPanel from '../components/DevPanel.vue';
import GameFrame from '../components/GameFrame.vue';
import MessageList from '../components/MessageList.vue';
import MessageLog from '../components/MessageLog.vue';
import { useConsoleRoom } from '../composables/useConsoleRoom';
import { useMessageLog, type LogLayer, type Traffic } from '../devtools/message-log';
import { useLobby } from '../composables/useLobby';
import { controllerJoinUrl } from '../join-url';

const { messages, connected } = useLobby('host');
const {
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
} = useConsoleRoom({ onTraffic: (traffic) => record('socket', traffic) });

// Le journal n'enregistre qu'en mode développeur.
const log = useMessageLog();
const { entries: logEntries, paused: logPaused } = log;
function record(layer: LogLayer, traffic: Traffic): void {
  if (devMode.value) log.record(layer, traffic);
}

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
          {{ p.nickname }}<span v-if="p.playerId === hostPlayerId"> (hôte)</span>
          <span v-if="p.simulated" class="badge">Simulée</span>
        </span>
      </div>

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
    </section>

    <section class="right">
      <h2>Messages</h2>
      <MessageList :messages="messages" big />
    </section>

    <!-- Le simulateur reste visible pendant la partie : colonne fixe à droite, au-dessus du jeu. -->
    <aside v-if="devMode" class="dev-aside">
      <DevPanel :code="code" />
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
      :game-id="currentGame.gameId"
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
.right h2 {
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
  background: #23294a;
  padding: 6px 12px;
  border-radius: 16px;
}
</style>
