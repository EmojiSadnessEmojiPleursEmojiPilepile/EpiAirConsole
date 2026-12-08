<script setup lang="ts">
import type { PublicPlayer } from '@capslock/protocol';
import { formatLatency, type PlayerLatency } from '../devtools/latency';

// Latence de chaque joueur (CONTROLLERS_AND_SDK.md, section 12.3).
defineProps<{
  players: readonly PublicPlayer[];
  latencies: Readonly<Record<string, PlayerLatency>>;
}>();

const METHODS = { exact: 'Exacte', estimated: 'Estimée' } as const;
</script>

<template>
  <section class="latency" aria-labelledby="latency-title">
    <h2 id="latency-title">Latence</h2>
    <p v-if="players.length === 0">Aucun joueur dans le salon.</p>
    <table v-else>
      <thead>
        <tr>
          <th scope="col">Joueur</th>
          <th scope="col">Latence</th>
          <th scope="col">Mesure</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="player in players" :key="player.playerId" :data-player="player.playerId">
          <th scope="row">{{ player.nickname }}</th>
          <template v-if="latencies[player.playerId]">
            <td>{{ formatLatency(latencies[player.playerId]!.ms) }}</td>
            <td>{{ METHODS[latencies[player.playerId]!.method] }}</td>
          </template>
          <template v-else>
            <td>—</td>
            <td>En attente</td>
          </template>
        </tr>
      </tbody>
    </table>
    <p class="hint">Moyenne des 10 dernières mesures. Le rendu du jeu n'est pas compté.</p>
  </section>
</template>

<style scoped>
.latency {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
h2 {
  margin: 0;
  font-size: 18px;
}
p {
  margin: 0;
}
table {
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
th,
td {
  padding: 6px 8px;
  border-bottom: 1px solid #3a4170;
  text-align: left;
}
.hint {
  font-size: 13px;
  color: #c8cde8;
}
</style>
