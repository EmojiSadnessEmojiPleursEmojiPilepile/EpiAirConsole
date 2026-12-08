<script setup lang="ts">
import { computed } from 'vue';
import QrcodeVue from 'qrcode.vue';
import GameFrame from '../components/GameFrame.vue';
import MessageList from '../components/MessageList.vue';
import { useConsoleRoom } from '../composables/useConsoleRoom';
import { useLobby } from '../composables/useLobby';

const { messages, connected } = useLobby('host');
const { code, players, hostPlayerId, error, currentGame, send, onServerMessage, gameState } =
  useConsoleRoom();

// Le journal du mode développeur (#73) remplacera la console du navigateur.
function logGame(entry: { level: string; message: string }): void {
  console.info(`[jeu] ${entry.level} : ${entry.message}`);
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

const configuredHost = import.meta.env.VITE_HOST_IP;
const configuredServerHost = import.meta.env.VITE_SERVER_URL
  ? new URL(import.meta.env.VITE_SERVER_URL).hostname
  : undefined;
const isLocalHost = (host: string): boolean => ['localhost', '127.0.0.1', '[::1]'].includes(host);

const joinUrl = computed(() => {
  const { protocol, hostname, port } = window.location;
  const host =
    configuredHost ??
    (!isLocalHost(hostname)
      ? hostname
      : configuredServerHost && !isLocalHost(configuredServerHost)
        ? configuredServerHost
        : hostname);
  const room = code.value ? `&code=${code.value}` : '';
  return `${protocol}//${host}${port ? ':' + port : ''}/?mode=join${room}`;
});
</script>

<template>
  <main class="host">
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
        </span>
      </div>
    </section>

    <section class="right">
      <h2>Messages</h2>
      <MessageList :messages="messages" big />
    </section>

    <GameFrame
      v-if="currentGame"
      :key="currentGame.matchId"
      :game-id="currentGame.gameId"
      :send="send"
      :state="gameState"
      :subscribe="onServerMessage"
      @log="logGame"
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
.chip {
  background: #23294a;
  padding: 6px 12px;
  border-radius: 16px;
}
</style>
