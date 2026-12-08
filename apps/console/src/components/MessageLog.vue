<script setup lang="ts">
import type { PublicPlayer } from '@capslock/protocol';
import { computed, ref } from 'vue';
import {
  ALL_PLAYERS,
  directionLabel,
  exportEntries,
  filterEntries,
  formatTime,
  type LogEntry,
} from '../devtools/message-log';

// Journal du mode développeur (CONTROLLERS_AND_SDK.md, section 12.2).
const props = defineProps<{
  entries: readonly LogEntry[];
  players: readonly PublicPlayer[];
  paused: boolean;
  code: string | null;
}>();

const emit = defineEmits<{ pause: [paused: boolean]; clear: [] }>();

const type = ref<string | null>(null);
const player = ref<string | null>(null);
const hideContinuous = ref(true);

const types = computed(() => [...new Set(props.entries.map((entry) => entry.type))].sort());
const shown = computed(() =>
  filterEntries(props.entries, {
    type: type.value,
    player: player.value,
    hideContinuous: hideContinuous.value,
  }),
);
// Le plus récent en haut.
const newestFirst = computed(() => [...shown.value].reverse());

function nameOf(playerId: string): string {
  if (playerId === ALL_PLAYERS) return 'Tous';
  return props.players.find((item) => item.playerId === playerId)?.nickname ?? playerId;
}

function names(entry: LogEntry): string {
  return entry.players.length > 0 ? entry.players.map(nameOf).join(', ') : '—';
}

function content(entry: LogEntry): string {
  return JSON.stringify(entry.payload) ?? '';
}

// Exporte les lignes affichées, avec les filtres en cours.
function download(): void {
  const blob = new Blob([exportEntries(shown.value)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `journal-${props.code ?? 'salon'}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}
</script>

<template>
  <section class="message-log" aria-labelledby="message-log-title">
    <h2 id="message-log-title">Journal des messages</h2>

    <div class="filters">
      <label class="field" for="log-type">
        Type
        <select id="log-type" v-model="type">
          <option :value="null">Tous les types</option>
          <option v-for="item in types" :key="item" :value="item">{{ item }}</option>
        </select>
      </label>
      <label class="field" for="log-player">
        Joueur
        <select id="log-player" v-model="player">
          <option :value="null">Tous les joueurs</option>
          <option v-for="item in players" :key="item.playerId" :value="item.playerId">
            {{ item.nickname }}
          </option>
        </select>
      </label>
      <label class="check" for="log-continuous">
        <input id="log-continuous" v-model="hideContinuous" type="checkbox" />
        Masquer les entrées continues
      </label>
    </div>

    <div class="actions">
      <button type="button" @click="emit('pause', !paused)">
        {{ paused ? 'Reprendre le journal' : 'Mettre le journal en pause' }}
      </button>
      <button type="button" :disabled="shown.length === 0" @click="download">
        Exporter en JSON
      </button>
      <button type="button" :disabled="entries.length === 0" @click="emit('clear')">Vider</button>
    </div>

    <p class="count">
      {{ shown.length }} messages affichés sur {{ entries.length }}
      <span v-if="paused"> · en pause</span>
    </p>

    <!-- tabindex : la liste défile au clavier. -->
    <ol class="entries" tabindex="0" aria-label="Messages du journal, le plus récent en haut">
      <li v-for="entry in newestFirst" :key="entry.id" class="entry">
        <p class="meta">
          <span class="time">{{ formatTime(entry.time) }}</span>
          <span>{{ directionLabel(entry) }}</span>
          <span>{{ names(entry) }}</span>
        </p>
        <p class="type">{{ entry.type }}<span v-if="entry.reply"> (réponse)</span></p>
        <pre class="payload">{{ content(entry) }}</pre>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.message-log {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
h2 {
  margin: 0;
  font-size: 18px;
}
.filters {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.check {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
}
.check input {
  width: 24px;
  height: 24px;
}
select {
  min-height: 44px;
  padding: 0 8px;
  border: 2px solid #3a4170;
  border-radius: 8px;
  background: #23294a;
  color: #fff;
  font: inherit;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
button {
  min-height: 44px;
  padding: 8px 12px;
  border: 2px solid #6ea8ff;
  border-radius: 8px;
  background: #23294a;
  color: #fff;
  font: inherit;
  cursor: pointer;
}
button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
button:focus-visible,
select:focus-visible,
input:focus-visible,
.entries:focus-visible {
  outline: 3px solid #ffb347;
  outline-offset: 2px;
}
.count {
  margin: 0;
  font-size: 14px;
}
.entries {
  max-height: 50vh;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
  border: 2px solid #3a4170;
  border-radius: 8px;
}
.entry {
  padding: 6px 8px;
  border-bottom: 1px solid #3a4170;
  font-size: 13px;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
  margin: 0;
  color: #c8cde8;
}
.time {
  font-variant-numeric: tabular-nums;
}
.type {
  margin: 2px 0;
  font-weight: bold;
}
.payload {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-all;
  font-size: 12px;
}
</style>
