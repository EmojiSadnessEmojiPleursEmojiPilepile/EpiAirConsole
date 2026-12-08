<script setup lang="ts">
import { io } from 'socket.io-client';
import { computed, nextTick, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import AccessibilityButton from './accessibility/AccessibilityButton.vue';
import AccessibilityMenu from './accessibility/AccessibilityMenu.vue';
import { applyAccessibility } from './accessibility/accessibility-options';
import ConnectionStatus from './components/ConnectionStatus.vue';
import { createBeeper, playHaptics } from './device/haptics';
import {
  isTouchDevice,
  lockOrientation,
  orientationMatches,
  requestFullscreen,
} from './device/screen-orientation';
import { createWakeLock, type WakeLockApi } from './device/wake-lock';
import ControllerLayout from './layout/ControllerLayout.vue';
import { t } from './i18n/fr';
import { createControllerSession } from './session/controller-session';
import { roomFromUrl } from './session/room-code';
import JoinView from './views/JoinView.vue';
import LobbyView from './views/LobbyView.vue';

const beeper = createBeeper();
const hapticsVisible = ref(false);

const session = createControllerSession({
  socket: io('/controller', { autoConnect: false }),
  storage: sessionStorage,
  preferences: localStorage,
  initialCode: roomFromUrl(window.location.search),
  onHaptics: (pattern) =>
    playHaptics(pattern, accessibility.value, {
      vibrate: typeof navigator.vibrate === 'function' ? (p) => navigator.vibrate(p) : undefined,
      beep: beeper.beep,
      show: (visible) => (hapticsVisible.value = visible),
    }),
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

// Fonctions du téléphone : plein écran et orientation seulement sur un écran tactile.
const touch = isTouchDevice();
const wakeLock = createWakeLock(
  (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock,
  () => document.visibilityState === 'visible',
);
const orientationLocked = ref(false);
const orientationTick = ref(0);
const showRotate = computed(() => {
  void orientationTick.value;
  const current = layout.value;
  return (
    touch &&
    current !== null &&
    !orientationLocked.value &&
    !orientationMatches(current.orientation)
  );
});

watch(phase, (value) => void (value === 'joined' ? wakeLock.acquire() : wakeLock.release()), {
  immediate: true,
});

watch(layout, async (current) => {
  orientationLocked.value = false;
  if (touch && current) orientationLocked.value = await lockOrientation(current.orientation);
});

// Le plein écran demande un geste : il part avec l'appui sur « Rejoindre » ou « Reprendre ici ».
function join(codeInput: string, nickname: string): void {
  if (touch) requestFullscreen();
  void session.join(codeInput, nickname);
}

function retry(): void {
  if (touch) requestFullscreen();
  session.retry();
}

function onVisibilityChange(): void {
  if (document.visibilityState !== 'visible') return;
  void session.checkConnection();
  void wakeLock.resume();
}

function onOrientationChange(): void {
  orientationTick.value += 1;
}

onMounted(() => {
  session.start();
  document.addEventListener('visibilitychange', onVisibilityChange);
  document.addEventListener('pointerdown', beeper.unlock, { capture: true });
  window.addEventListener('resize', onOrientationChange);
});
onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange);
  document.removeEventListener('pointerdown', beeper.unlock, { capture: true });
  window.removeEventListener('resize', onOrientationChange);
  void wakeLock.release();
  session.stop();
});
</script>

<template>
  <div class="app" :class="{ 'haptics-on': hapticsVisible }">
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
        <button class="button" type="button" @click="retry">
          {{ t.replaced.retry }}
        </button>
      </main>

      <template v-else-if="phase === 'joined' && layout && roomState === 'in-game'">
        <p v-if="showRotate" class="rotate-notice" role="status">
          {{ t.layout.rotate[layout.orientation] }}
        </p>
        <ControllerLayout
          :layout="layout"
          :private-values="privateValues"
          @input="session.sendInput"
        />
      </template>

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
        @submit="join"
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
/* Remplace la vibration quand le téléphone ne vibre pas. */
.haptics-on {
  box-shadow: inset 0 0 0 6px var(--color-flame);
}
.rotate-notice {
  margin: 0.5rem 1rem 0;
  padding: 0.5rem 0.75rem;
  border: 2px solid var(--color-flame);
  border-radius: var(--radius);
  font-weight: 700;
}
.app-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: none;
}
</style>
