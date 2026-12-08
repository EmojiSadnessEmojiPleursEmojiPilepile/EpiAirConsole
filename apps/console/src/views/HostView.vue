<script setup lang="ts">
import { computed, ref } from 'vue';
import QrcodeVue from 'qrcode.vue';
import { useLobby } from '../composables/useLobby';
import { GAMES } from '../types';

const { players, connected, game, startGame, stopGame } = useLobby('host');

// Nombre minimum de joueurs pour pouvoir choisir un jeu (mets 0 pour tester seul)
const MIN_PLAYERS = 1;

// 'lobby' = salle d'attente · 'select' = choix du jeu
const view = ref<'lobby' | 'select'>('lobby');

const currentGame = computed(() => GAMES.find((g) => g.id === game.value) ?? null);
const canSelect = computed(() => connected.value && players.value.length >= MIN_PLAYERS);

function launch(id: (typeof GAMES)[number]['id']): void {
  startGame(id);
}

function backToLobby(): void {
  stopGame();
  view.value = 'lobby';
}

// ---------- URL du QR code (inchangé) ----------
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
  <!-- ========== Jeu en cours ========== -->
  <main v-if="currentGame" class="stage center">
    <p class="muted">Jeu en cours</p>
    <div class="emoji">{{ currentGame.emoji }}</div>
    <h1>{{ currentGame.name }}</h1>
    <div class="chips">
      <span v-for="(p, i) in players" :key="i" class="chip">{{ p }}</span>
    </div>
    <!-- TODO : le composant du jeu viendra ici -->
    <button class="button secondary" @click="backToLobby">Arrêter et revenir au lobby</button>
  </main>

  <!-- ========== Sélection du jeu ========== -->
  <main v-else-if="view === 'select'" class="stage">
    <header class="bar">
      <button class="button secondary" @click="view = 'lobby'">← Salle d'attente</button>
      <span class="muted">{{ players.length }} joueur{{ players.length > 1 ? 's' : '' }} connecté{{ players.length > 1 ? 's' : '' }}</span>
    </header>

    <h1 class="center-title">Choisis un jeu</h1>
    <div class="games">
      <button v-for="g in GAMES" :key="g.id" class="card" @click="launch(g.id)">
        <span class="emoji">{{ g.emoji }}</span>
        <span class="card-title">{{ g.name }}</span>
        <span class="muted">{{ g.description }}</span>
      </button>
    </div>
  </main>

  <!-- ========== Salle d'attente ========== -->
  <main v-else class="stage lobby">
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
      <p v-if="!connected" class="error">Serveur injoignable</p>
    </section>

    <section class="right">
      <h2>Salle d'attente — {{ players.length }} joueur{{ players.length > 1 ? 's' : '' }}</h2>
      <div class="chips big">
        <span v-for="(p, i) in players" :key="i" class="chip">{{ p }}</span>
        <p v-if="!players.length" class="muted">En attente de joueurs…</p>
      </div>

      <button class="button start" :disabled="!canSelect" @click="view = 'select'">
        Choisir un jeu →
      </button>
      <p v-if="players.length < MIN_PLAYERS" class="muted">
        Il faut au moins {{ MIN_PLAYERS }} joueur{{ MIN_PLAYERS > 1 ? 's' : '' }} pour continuer.
      </p>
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
.stage { height: 100vh; padding: 16px; box-sizing: border-box; display: flex; }
.stage.center { flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 16px; }
.lobby { gap: 24px; }

.left { width: 320px; display: flex; flex-direction: column; align-items: center; }
.right { flex: 1; display: flex; flex-direction: column; min-width: 0; }

h1 { font-size: 32px; margin: 0 0 16px; }
h2 { font-size: 22px; margin: 0 0 16px; }
.qr { background: #fff; padding: 16px; border-radius: 12px; line-height: 0; }
.url { color: #6ea8ff; font-size: 12px; word-break: break-all; text-align: center; }

.chips { display: flex; flex-wrap: wrap; gap: 8px; }
.chips.big { flex: 1; align-content: flex-start; margin-bottom: 16px; overflow-y: auto; }
.chips.big .chip { font-size: 20px; padding: 10px 18px; }
.chip { background: #23294a; padding: 6px 12px; border-radius: 16px; }

.start { font-size: 20px; padding: 16px; }

.stage:has(.games) { flex-direction: column; }
.bar { display: flex; justify-content: space-between; align-items: center; }
.center-title { text-align: center; margin: 24px 0; }
.games { flex: 1; display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; align-items: stretch; padding-bottom: 24px; }

.card {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
  background: #1a1f38; color: #fff; border: 2px solid transparent; border-radius: 20px;
  padding: 24px; cursor: pointer; font-family: inherit; transition: transform .15s, border-color .15s;
}
.card:hover { transform: translateY(-4px); border-color: #3b6cff; }
.card-title { font-size: 28px; font-weight: 700; }
.emoji { font-size: 72px; line-height: 1; }

.secondary { background: #23294a; }

@media (max-width: 800px) {
  .lobby { flex-direction: column; overflow-y: auto; height: auto; min-height: 100vh; }
  .left { width: 100%; }
  .games { grid-template-columns: 1fr; }
}
</style>
