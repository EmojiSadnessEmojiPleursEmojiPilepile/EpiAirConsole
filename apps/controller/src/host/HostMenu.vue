<script setup lang="ts">
import type {
  ClientPayload,
  GameIndexEntry,
  PublicPlayer,
  ServerPayload,
} from '@capslock/protocol';
import { computed, nextTick, onMounted, onUnmounted, ref, useId, useTemplateRef } from 'vue';
import { localized, t } from '../i18n/fr';
import { keyStyle } from '../skin';
import type { HostCommand } from '../session/controller-session';
import DevModeSwitch from './DevModeSwitch.vue';
import { fetchGameIndex } from './game-index';

const props = withDefaults(
  defineProps<{
    players: PublicPlayer[];
    playerId: string | null;
    roomState: ServerPayload<'room:state'>['state'];
    currentGameId: string | null;
    paused: boolean;
    devMode: boolean;
    run: <T extends HostCommand>(type: T, payload: ClientPayload<T>) => Promise<string | null>;
    loadGames?: () => Promise<GameIndexEntry[] | null>;
  }>(),
  { loadGames: () => fetchGameIndex() },
);
const emit = defineEmits<{ close: [] }>();

type Confirmation = { action: 'room:kick' | 'room:transfer-host'; player: PublicPlayer };

const id = useId();
const title = useTemplateRef<HTMLHeadingElement>('title');
const confirmButton = useTemplateRef<HTMLButtonElement[]>('confirmButton');
const confirmQuitButton = useTemplateRef<HTMLButtonElement>('confirmQuitButton');
const confirmingQuit = ref(false);
const games = ref<GameIndexEntry[] | null | 'loading'>('loading');
const confirming = ref<Confirmation | null>(null);
const message = ref('');
const failed = ref(false);
const repoUrl = ref('');
const localUrl = ref('http://localhost:5175/');

const others = computed(() => props.players.filter((p) => p.playerId !== props.playerId));
const choosing = computed(() => props.roomState !== 'in-game');

async function send<T extends HostCommand>(type: T, payload: ClientPayload<T>): Promise<void> {
  const error = await props.run(type, payload);
  failed.value = error !== null;
  message.value = error ?? t.host.done;
}

async function importGame(): Promise<void> {
  failed.value = false;
  message.value = t.host.importing;
  const error = await props.run('game:import', { url: repoUrl.value.trim() });
  failed.value = error !== null;
  message.value = error ?? t.host.imported;
  if (error === null) games.value = await props.loadGames();
}

async function loadLocal(): Promise<void> {
  const error = await props.run('game:load-local', { url: localUrl.value.trim() });
  failed.value = error !== null;
  message.value = error ?? t.host.localSent;
}

async function ask(action: Confirmation['action'], player: PublicPlayer): Promise<void> {
  confirming.value = { action, player };
  await nextTick();
  confirmButton.value?.[0]?.focus();
}

async function confirm(): Promise<void> {
  const current = confirming.value;
  if (!current) return;
  confirming.value = null;
  await send(current.action, { playerId: current.player.playerId });
}

async function askQuit(): Promise<void> {
  confirmingQuit.value = true;
  await nextTick();
  confirmQuitButton.value?.focus();
}

async function confirmQuit(): Promise<void> {
  confirmingQuit.value = false;
  await send('game:quit', {});
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close');
}

onMounted(async () => {
  title.value?.focus();
  document.addEventListener('keydown', onKeyDown);
  games.value = await props.loadGames();
});
onUnmounted(() => document.removeEventListener('keydown', onKeyDown));

// Actions qui retirent un joueur ou arrêtent la partie : touche rouge, et leur texte le dit.
const dangerKey = keyStyle(0);
</script>

<template>
  <section class="page host-menu" :aria-labelledby="`${id}-title`">
    <h1 :id="`${id}-title`" ref="title" tabindex="-1">{{ t.host.title }}</h1>
    <p :role="failed ? 'alert' : 'status'" :class="{ error: failed }">{{ message }}</p>

    <section v-if="choosing" :aria-labelledby="`${id}-game`">
      <h2 :id="`${id}-game`">{{ t.host.game }}</h2>
      <p v-if="games === 'loading'">{{ t.host.loadingGames }}</p>
      <p v-else-if="games === null">{{ t.host.noGames }}</p>
      <fieldset v-else>
        <legend>{{ roomState === 'results' ? t.host.changeGame : t.host.chooseGame }}</legend>
        <label v-for="game in games" :key="game.id" :for="`${id}-${game.id}`" class="option">
          <input
            :id="`${id}-${game.id}`"
            type="radio"
            :name="`${id}-games`"
            :checked="currentGameId === game.id"
            @change="send('game:select', { gameId: game.id })"
          />
          <span>
            {{ localized(game.name) }}
            <span class="muted">({{ t.host.players(game.players.min, game.players.max) }})</span>
            <span v-if="game.source === 'imported'" class="badge">{{ t.host.unverified }}</span>
          </span>
        </label>
      </fieldset>
      <p v-if="currentGameId === null" class="muted">{{ t.host.noGameChosen }}</p>
      <button v-else class="button" type="button" @click="send('game:launch', {})">
        {{ roomState === 'results' ? t.host.replay : t.host.launch }}
      </button>
      <button
        v-if="roomState === 'results'"
        class="button"
        type="button"
        @click="send('game:quit', {})"
      >
        {{ t.host.backToLobby }}
      </button>
    </section>

    <section v-if="choosing" :aria-labelledby="`${id}-import`">
      <h2 :id="`${id}-import`">{{ t.host.importGame }}</h2>
      <form class="url-form" @submit.prevent="importGame">
        <label :for="`${id}-repo`" class="url-label">
          {{ t.host.repoUrl }}
          <input
            :id="`${id}-repo`"
            v-model="repoUrl"
            class="text-input"
            type="url"
            inputmode="url"
            autocomplete="off"
            placeholder="https://github.com/…"
            required
          />
        </label>
        <button class="button" type="submit">{{ t.host.importButton }}</button>
      </form>
      <form v-if="devMode" class="url-form" @submit.prevent="loadLocal">
        <label :for="`${id}-local`" class="url-label">
          {{ t.host.localUrl }}
          <input
            :id="`${id}-local`"
            v-model="localUrl"
            class="text-input"
            type="url"
            inputmode="url"
            autocomplete="off"
            required
          />
        </label>
        <button class="button" type="submit">{{ t.host.localButton }}</button>
      </form>
    </section>

    <section v-if="!choosing" :aria-labelledby="`${id}-match`">
      <h2 :id="`${id}-match`">{{ t.host.match }}</h2>
      <button v-if="paused" class="button" type="button" @click="send('game:resume', {})">
        {{ t.host.resume }}
      </button>
      <button v-else class="button" type="button" @click="send('game:pause', {})">
        {{ t.host.pause }}
      </button>
      <div v-if="confirmingQuit" class="actions">
        <p class="full">{{ t.host.confirmQuit }}</p>
        <button
          ref="confirmQuitButton"
          class="button"
          :style="dangerKey"
          type="button"
          @click="confirmQuit"
        >
          {{ t.host.confirm }}
        </button>
        <button class="button" type="button" @click="confirmingQuit = false">
          {{ t.host.cancel }}
        </button>
      </div>
      <button v-else class="button" :style="dangerKey" type="button" @click="askQuit">
        {{ t.host.quit }}
      </button>
    </section>

    <section v-if="roomState === 'lobby'" :aria-labelledby="`${id}-players`">
      <h2 :id="`${id}-players`">{{ t.host.roomPlayers }}</h2>
      <p v-if="others.length === 0" class="muted">{{ t.host.noOtherPlayer }}</p>
      <ul class="players">
        <li v-for="player in others" :key="player.playerId" class="panel player">
          <p class="name">{{ player.nickname }}</p>
          <div v-if="confirming?.player.playerId === player.playerId" class="actions">
            <p class="full">
              {{
                confirming.action === 'room:kick'
                  ? t.host.confirmKick(player.nickname)
                  : t.host.confirmMakeHost(player.nickname)
              }}
            </p>
            <button
              ref="confirmButton"
              class="button"
              :style="dangerKey"
              type="button"
              @click="confirm"
            >
              {{ t.host.confirm }}
            </button>
            <button class="button" type="button" @click="confirming = null">
              {{ t.host.cancel }}
            </button>
          </div>
          <div v-else class="actions">
            <button
              v-if="player.status === 'connected'"
              class="button"
              type="button"
              @click="ask('room:transfer-host', player)"
            >
              {{ t.host.makeHost(player.nickname) }}
            </button>
            <button
              class="button"
              :style="dangerKey"
              type="button"
              @click="ask('room:kick', player)"
            >
              {{ t.host.kick(player.nickname) }}
            </button>
          </div>
        </li>
      </ul>
    </section>

    <DevModeSwitch :enabled="devMode" @change="send('room:dev-mode', { enabled: $event })" />

    <button class="button" type="button" @click="emit('close')">{{ t.host.close }}</button>
  </section>
</template>

<style scoped>
h1:focus {
  outline: none;
}
h2 {
  margin-bottom: 0.5rem;
  font-size: 1.125rem;
}
section > section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.error {
  color: var(--alert);
  font-weight: 700;
}
fieldset {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0.75rem;
  border: 2px solid var(--outline);
  border-radius: var(--radius);
}
legend {
  padding: 0 0.25rem;
  font-weight: 700;
}
.option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: var(--touch-target-min);
  padding: 0 0.75rem;
  border: 2px solid var(--text-muted);
  border-radius: var(--radius);
  background: var(--surface-panel);
}
.option:has(input:checked) {
  border-color: var(--focus);
}
.option input {
  width: 1.5rem;
  height: 1.5rem;
  margin: 0;
  accent-color: var(--focus);
}
.url-form,
.url-label {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.text-input {
  width: 100%;
  box-sizing: border-box;
  min-height: var(--touch-target-min);
  padding: 0 0.75rem;
  border: 2px solid var(--text-muted);
  border-radius: var(--radius);
  background: var(--surface-panel);
  color: inherit;
  font: inherit;
}
.badge {
  margin-left: 0.25rem;
  font-weight: 700;
}
.players {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.name {
  margin: 0 0 0.5rem;
  font-weight: 700;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.actions .button {
  flex: 1 1 10rem;
}
.full {
  flex-basis: 100%;
  margin: 0;
}
</style>
