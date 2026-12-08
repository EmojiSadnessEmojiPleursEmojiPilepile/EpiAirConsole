<script setup lang="ts">
import { io } from 'socket.io-client';
import { onMounted, onUnmounted } from 'vue';
import ConnectionStatus from './components/ConnectionStatus.vue';
import ControllerLayout from './layout/ControllerLayout.vue';
import { t } from './i18n/fr';
import { createControllerSession } from './session/controller-session';
import { roomFromUrl } from './session/room-code';
import JoinView from './views/JoinView.vue';
import LobbyView from './views/LobbyView.vue';

const session = createControllerSession({
  socket: io('/controller', { autoConnect: false }),
  storage: sessionStorage,
  initialCode: roomFromUrl(window.location.search),
});
const { phase, connected, code, error, notice, players, playerId, hostPlayerId, roomState } =
  session;
const { layout, privateValues } = session;

function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') void session.checkConnection();
}

onMounted(() => {
  session.start();
  document.addEventListener('visibilitychange', onVisibilityChange);
});
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange);
  session.stop();
});
</script>

<template>
  <ConnectionStatus :connected="connected || phase === 'join' || phase === 'replaced'" />

  <main v-if="phase === 'resuming'" class="page">
    <p role="status">{{ t.resuming }}</p>
  </main>

  <main v-else-if="phase === 'replaced'" class="page">
    <h1>{{ t.replaced.title }}</h1>
    <p>{{ t.replaced.text }}</p>
    <button class="button" type="button" @click="session.retry()">{{ t.replaced.retry }}</button>
  </main>

  <ControllerLayout
    v-else-if="phase === 'joined' && layout && roomState === 'in-game'"
    :layout="layout"
    :private-values="privateValues"
    @input="session.sendInput"
  />

  <LobbyView
    v-else-if="phase === 'joined'"
    :players="players"
    :player-id="playerId"
    :host-player-id="hostPlayerId"
    :room-state="roomState"
  />

  <JoinView
    v-else
    :code="code"
    :error="error"
    :notice="notice"
    :busy="phase === 'joining'"
    @submit="session.join"
  />
</template>
