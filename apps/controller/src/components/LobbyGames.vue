<script setup lang="ts">
import type { ClientPayload, GameIndexEntry, PublicPlayer } from '@capslock/protocol';
import { computed, onMounted, ref, useId } from 'vue';
import { fetchGameIndex } from '../host/game-index';
import { localized, t } from '../i18n/fr';
import type { Proposal, SessionCommand } from '../session/controller-session';
import PlayerAvatar from './PlayerAvatar.vue';

const props = withDefaults(
  defineProps<{
    players: PublicPlayer[];
    playerId: string | null;
    isHost: boolean;
    currentGameId: string | null;
    proposals: Proposal[];
    run: <T extends SessionCommand>(type: T, payload: ClientPayload<T>) => Promise<string | null>;
    loadGames?: () => Promise<GameIndexEntry[] | null>;
  }>(),
  { loadGames: () => fetchGameIndex() },
);

const id = useId();
const games = ref<GameIndexEntry[] | null | 'loading'>('loading');
const error = ref('');

const myProposal = computed(
  () => props.proposals.find((proposal) => proposal.playerId === props.playerId)?.gameId ?? null,
);

function proposers(gameId: string): PublicPlayer[] {
  const ids = props.proposals.filter((p) => p.gameId === gameId).map((p) => p.playerId);
  return props.players.filter((player) => ids.includes(player.playerId));
}

// L'hôte choisit le jeu ; les autres joueurs le proposent ou retirent leur proposition.
function pressed(gameId: string): boolean {
  return props.isHost ? props.currentGameId === gameId : myProposal.value === gameId;
}

async function touch(gameId: string): Promise<void> {
  const refused = props.isHost
    ? await props.run('game:select', { gameId })
    : await props.run('game:propose', { gameId: pressed(gameId) ? null : gameId });
  error.value = refused ?? '';
}

async function launch(): Promise<void> {
  error.value = (await props.run('game:launch', {})) ?? '';
}

onMounted(async () => {
  games.value = await props.loadGames();
});
</script>

<template>
  <section :aria-labelledby="`${id}-title`">
    <h2 :id="`${id}-title`">{{ t.games.title }}</h2>
    <p v-if="games === 'loading'">{{ t.host.loadingGames }}</p>
    <p v-else-if="games === null">{{ t.host.noGames }}</p>
    <template v-else>
      <p class="muted">{{ isHost ? t.games.chooseHint : t.games.proposeHint }}</p>
      <ul class="games">
        <li v-for="game in games" :key="game.id">
          <button
            class="game panel"
            type="button"
            :aria-pressed="pressed(game.id)"
            @click="touch(game.id)"
          >
            <span class="name">
              {{ localized(game.name) }}
              <span v-if="currentGameId === game.id" class="chosen">({{ t.games.chosen }})</span>
            </span>
            <span class="muted">{{ t.host.players(game.players.min, game.players.max) }}</span>
            <span v-if="proposers(game.id).length" class="proposers">
              <PlayerAvatar
                v-for="player in proposers(game.id)"
                :key="player.playerId"
                class="proposer"
                :color="player.color"
                :shape="player.shape"
              />
              <span class="visually-hidden">
                {{ t.games.proposedBy(proposers(game.id).map((p) => p.nickname)) }}
              </span>
            </span>
          </button>
        </li>
      </ul>
      <button v-if="isHost && currentGameId !== null" class="button" type="button" @click="launch">
        {{ t.host.launch }}
      </button>
    </template>
    <p v-if="error" role="alert" class="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
h2 {
  margin-bottom: 0.5rem;
  font-size: 1.125rem;
}
.games {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0 0 0.75rem;
  padding: 0;
  list-style: none;
}
.game {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
  width: 100%;
  min-height: var(--touch-target-min);
  border: 3px solid transparent;
  color: var(--text-main);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
/* Jeu choisi ou proposé : contour épais et mention écrite pour l'hôte. */
.game[aria-pressed='true'] {
  border-color: var(--outline);
}
.game:focus-visible {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}
.name {
  font-weight: 700;
}
.chosen {
  font-weight: 400;
}
.proposers {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}
.proposer {
  width: 2rem;
  height: 2rem;
}
</style>
