<script setup lang="ts">
import { computed, ref } from 'vue';
import { useLobby } from '../composables/useLobby';
import { GAMES } from '../types';

const { players, connected, joined, error, game, join } = useLobby('player');

const name = ref('');

const currentGame = computed(() => GAMES.find((g) => g.id === game.value) ?? null);

async function onJoin(): Promise<void> {
  const n = name.value.trim();
  if (!n) return;
  if (roomCode && !(await joinRoom(roomCode, n))) return;
  join(n);
}
</script>

<template>
  <!-- ========== Saisie du pseudo ========== -->
  <main v-if="!joined" class="center">
    <h1>Rejoindre le lobby</h1>
    <input
      v-model="name"
      class="input"
      placeholder="Ton pseudo"
      maxlength="16"
      @keyup.enter="onJoin"
    />
    <button class="button" :disabled="!connected" @click="onJoin">Entrer</button>
    <p v-if="!connected" class="error">Serveur injoignable…</p>
    <p v-else-if="roomError" class="error">{{ roomError }}</p>
    <p v-else-if="error" class="error">{{ error }}</p>
  </main>

  <!-- ========== Jeu lancé par l'hôte ========== -->
  <main v-else-if="currentGame" class="center">
    <p class="muted">L'hôte a lancé</p>
    <div class="emoji">{{ currentGame.emoji }}</div>
    <h1>{{ currentGame.name }}</h1>
    <!-- TODO : l'interface manette / le jeu côté joueur viendra ici -->
    <p class="muted">Regarde l'écran principal !</p>
  </main>

  <!-- ========== Salle d'attente ========== -->
  <main v-else class="center">
    <div class="spinner" aria-hidden="true"></div>
    <h1>En attente de l'hôte…</h1>
    <p class="muted">
      Tu es connecté en tant que <strong>{{ name }}</strong>.
      <span v-if="!connected" class="error"> (hors ligne)</span>
    </p>
    <p class="muted">{{ players.length }} joueur{{ players.length > 1 ? 's' : '' }} dans la salle</p>
    <div class="chips">
      <span v-for="(p, i) in players" :key="i" class="chip">{{ p }}</span>
    </div>
  </main>
</template>

<style scoped>
.center {
  min-height: 100vh; display: flex; flex-direction: column; align-items: center;
  justify-content: center; text-align: center; gap: 12px; padding: 16px; box-sizing: border-box;
}
h1 { font-size: 28px; margin: 0 0 8px; }
.center .input { width: 100%; max-width: 400px; }
.emoji { font-size: 96px; line-height: 1; }

.chips { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; max-width: 400px; }
.chip { background: #23294a; padding: 6px 12px; border-radius: 16px; }

.spinner {
  width: 48px; height: 48px; border-radius: 50%;
  border: 5px solid #23294a; border-top-color: #3b6cff;
  animation: spin 1s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
</style>
