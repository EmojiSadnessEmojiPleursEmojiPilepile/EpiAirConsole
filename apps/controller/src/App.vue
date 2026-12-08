<script setup lang="ts">
import { io } from 'socket.io-client';
import { nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import AccessibilityButton from './accessibility/AccessibilityButton.vue';
import AccessibilityMenu from './accessibility/AccessibilityMenu.vue';
import { applyAccessibility } from './accessibility/accessibility-options';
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
  preferences: localStorage,
  initialCode: roomFromUrl(window.location.search),
});
const { phase, connected, code, error, notice, players, playerId, hostPlayerId, roomState } =
  session;
const { layout, privateValues, accessibility } = session;

const menuOpen = ref(false);
const menuButton = useTemplateRef<InstanceType<typeof AccessibilityButton>>('menuButton');

async function closeMenu(): Promise<void> {
  menuOpen.value = false;
  await nextTick();
  (menuButton.value?.$el as HTMLElement | undefined)?.focus();
}

watch(accessibility, (options) => applyAccessibility(options, document.documentElement), {
  immediate: true,
});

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
  <div class="app">
    <ConnectionStatus :connected="connected || phase === 'join' || phase === 'replaced'" />
    <header class="app-bar">
      <AccessibilityButton
        ref="menuButton"
        :aria-expanded="menuOpen"
        @click="menuOpen ? closeMenu() : (menuOpen = true)"
      />
    </header>

    <main v-if="menuOpen" class="app-content">
      <AccessibilityMenu
        :options="accessibility"
        @change="session.setAccessibility"
        @close="closeMenu"
      />
    </main>

    <!-- v-show : le menu ne fait pas perdre la saisie en cours ni l'état de la manette. -->
    <div v-show="!menuOpen" class="app-content">
      <main v-if="phase === 'resuming'" class="page">
        <p role="status">{{ t.resuming }}</p>
      </main>

      <main v-else-if="phase === 'replaced'" class="page">
        <h1>{{ t.replaced.title }}</h1>
        <p>{{ t.replaced.text }}</p>
        <button class="button" type="button" @click="session.retry()">
          {{ t.replaced.retry }}
        </button>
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
    </div>
  </div>
</template>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  height: 100dvh;
}
.app-bar {
  display: flex;
  justify-content: flex-end;
  padding: max(0.5rem, env(safe-area-inset-top)) max(0.75rem, env(safe-area-inset-right)) 0 0.75rem;
}
.app-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: none;
}
</style>
