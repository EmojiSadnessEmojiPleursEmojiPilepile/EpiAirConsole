<script setup lang="ts">
import {
  GAME_INDEX_PATH,
  gameIndexSchema,
  type GameIndexEntry,
  type PublicPlayer,
  type ServerPayload,
} from '@capslock/protocol';
import { onMounted, ref } from 'vue';
import { avatarSrcset } from '../avatar';

type Proposal = ServerPayload<'room:state'>['proposals'][number];

const props = defineProps<{
  players: PublicPlayer[];
  currentGameId: string | null;
  proposals: Proposal[];
}>();

const games = ref<GameIndexEntry[] | null | 'loading'>('loading');
const locale = navigator.language.startsWith('en') ? 'en' : 'fr';

function proposers(gameId: string): PublicPlayer[] {
  const ids = props.proposals.filter((p) => p.gameId === gameId).map((p) => p.playerId);
  return props.players.filter((player) => ids.includes(player.playerId));
}

function playerCount({ min, max }: GameIndexEntry['players']): string {
  return min === max ? `${min} joueurs` : `${min} à ${max} joueurs`;
}

onMounted(async () => {
  try {
    const response = await fetch(GAME_INDEX_PATH);
    games.value = response.ok
      ? (gameIndexSchema.safeParse(await response.json()).data ?? null)
      : null;
  } catch {
    games.value = null;
  }
});
</script>

<template>
  <section class="games" aria-labelledby="lobby-games-title">
    <h2 id="lobby-games-title">Jeux</h2>
    <p v-if="games === 'loading'" class="muted">Chargement des jeux…</p>
    <p v-else-if="games === null" class="muted">Liste des jeux indisponible.</p>
    <ul v-else>
      <li v-for="game in games" :key="game.id" :class="{ chosen: currentGameId === game.id }">
        <div>
          <span class="name">{{ game.name[locale] }}</span>
          <span v-if="currentGameId === game.id" class="badge">Choisi par l'hôte</span>
          <div class="muted">{{ playerCount(game.players) }}</div>
        </div>
        <div v-if="proposers(game.id).length" class="proposers">
          <img
            v-for="player in proposers(game.id)"
            :key="player.playerId"
            alt=""
            :srcset="avatarSrcset(player.shape, player.color)"
          />
          <span class="visually-hidden">
            Proposé par
            {{
              proposers(game.id)
                .map((p) => p.nickname)
                .join(', ')
            }}
          </span>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.games {
  width: 100%;
}
h2 {
  margin: 0 0 8px;
  font-size: 18px;
}
ul {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border: 3px solid transparent;
  border-radius: 12px;
  background: #23294a;
}
/* Jeu choisi : contour et mention écrite, pas seulement une couleur. */
li.chosen {
  border-color: #fff;
}
.name {
  font-weight: 700;
}
.badge {
  margin-left: 6px;
  padding: 2px 8px;
  border-radius: 8px;
  background: #fff;
  color: #1a1a1a;
  font-size: 12px;
  font-weight: bold;
}
.proposers {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
}
.proposers img {
  width: 36px;
  height: 36px;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
