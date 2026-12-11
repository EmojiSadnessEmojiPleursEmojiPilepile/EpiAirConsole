<script setup lang="ts">
import type { ClientPayload, PublicPlayer, ServerPayload } from '@capslock/protocol';
import { computed } from 'vue';
import ChatPanel from '../components/ChatPanel.vue';
import PlayerAvatar from '../components/PlayerAvatar.vue';
import ProfilePicker from '../components/ProfilePicker.vue';
import DevModeSwitch from '../host/DevModeSwitch.vue';
import { t } from '../i18n/fr';
import LobbyGames from '../components/LobbyGames.vue';
import type { ChatEntry, Proposal, SessionCommand } from '../session/controller-session';

const props = defineProps<{
  players: PublicPlayer[];
  playerId: string | null;
  hostPlayerId: string | null;
  roomState: ServerPayload<'room:state'>['state'];
  devMode: boolean;
  chat: ChatEntry[];
  sendChat: (text: string) => Promise<string | null>;
  sendProfile: (profile: { color?: number; shape?: number }) => Promise<string | null>;
  currentGameId: string | null;
  proposals: Proposal[];
  run: <T extends SessionCommand>(type: T, payload: ClientPayload<T>) => Promise<string | null>;
}>();
const emit = defineEmits<{ 'dev-mode': [enabled: boolean] }>();

const me = computed(() => props.players.find((p) => p.playerId === props.playerId) ?? null);
function tags(player: PublicPlayer): string[] {
  const list: string[] = [];
  if (player.playerId === props.playerId) list.push(t.lobby.you);
  if (player.playerId === props.hostPlayerId) list.push(t.lobby.host);
  if (player.status === 'disconnected') list.push(t.lobby.disconnected);
  return list;
}

const status = computed(() => {
  if (props.roomState === 'in-game') return t.lobby.inGame;
  if (props.roomState === 'results') return t.lobby.results;
  return t.lobby.waiting;
});
</script>

<template>
  <main class="page">
    <h1>{{ t.lobby.title }}</h1>

    <div v-if="me" class="panel me">
      <PlayerAvatar :color="me.color" :shape="me.shape" />
      <p class="me-name">{{ me.nickname }}</p>
    </div>
    <ProfilePicker
      v-if="me && roomState !== 'in-game'"
      :me="me"
      :players="players"
      :send="sendProfile"
    />
    <template v-if="playerId !== null && playerId === hostPlayerId">
      <p>{{ t.lobby.youAreHost }}</p>
      <DevModeSwitch :enabled="devMode" @change="emit('dev-mode', $event)" />
    </template>
    <p role="status">{{ status }}</p>

    <LobbyGames
      v-if="roomState !== 'in-game'"
      :players="players"
      :player-id="playerId"
      :is-host="playerId !== null && playerId === hostPlayerId"
      :current-game-id="currentGameId"
      :proposals="proposals"
      :run="run"
    />

    <section aria-labelledby="players-title">
      <h2 id="players-title">{{ t.lobby.players(players.length) }}</h2>
      <ul class="players">
        <li v-for="player in players" :key="player.playerId" class="player">
          <PlayerAvatar :color="player.color" :shape="player.shape" />
          <span>
            {{ player.nickname }}
            <span v-if="tags(player).length" class="muted">({{ tags(player).join(', ') }})</span>
          </span>
        </li>
      </ul>
    </section>

    <ChatPanel v-if="roomState !== 'in-game'" :entries="chat" :send="sendChat" />
  </main>
</template>

<style scoped>
.me {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.me-name {
  font-size: 1.25rem;
  font-weight: 700;
}
h2 {
  margin-bottom: 0.5rem;
  font-size: 1.125rem;
}
.players {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.player {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
</style>
