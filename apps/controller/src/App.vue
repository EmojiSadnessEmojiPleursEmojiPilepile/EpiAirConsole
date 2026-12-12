<script setup lang="ts">
import { forcedOrientation, SIMULATED_INPUT_MESSAGE } from '@capslock/protocol';
import { io } from 'socket.io-client';
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  provide,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import AccessibilityButton from './accessibility/AccessibilityButton.vue';
import AccessibilityMenu from './accessibility/AccessibilityMenu.vue';
import { applyAccessibility } from './accessibility/accessibility-options';
import AccountButton from './account/AccountButton.vue';
import AccountMenu from './account/AccountMenu.vue';
import { fetchMe, type PublicAccount } from './account/auth-client';
import ConnectionStatus from './components/ConnectionStatus.vue';
import StateIllustration from './components/StateIllustration.vue';
import HostButton from './host/HostButton.vue';
import HostMenu from './host/HostMenu.vue';
import { createBeeper, playHaptics } from './device/haptics';
import {
  isTouchDevice,
  lockOrientation,
  orientationMatches,
  requestFullscreen,
} from './device/screen-orientation';
import { SIMULATED } from './device/simulated';
import { createWakeLock, type WakeLockApi } from './device/wake-lock';
import ControllerLayout from './layout/ControllerLayout.vue';
import { t } from './i18n/fr';
import { createControllerSession } from './session/controller-session';
import { roomFromUrl, simFromUrl } from './session/room-code';
import { scopedStorage } from './session/session-storage';
import JoinView from './views/JoinView.vue';
import LobbyView from './views/LobbyView.vue';

// Manette simulée : emplacement lu dans l'adresse (ADR-0020).
const sim = simFromUrl(window.location.search);
const simulated = sim !== null;
provide(SIMULATED, simulated);

const beeper = createBeeper();
const hapticsVisible = ref(false);

const session = createControllerSession({
  socket: io('/controller', { autoConnect: false }),
  storage: simulated ? scopedStorage(sessionStorage, `sim-${sim}`) : sessionStorage,
  preferences: localStorage,
  initialCode: roomFromUrl(window.location.search),
  simulated,
  // La console mesure la latence exacte d'une manette simulée : même origine, même horloge.
  onInputSent: simulated
    ? (input) =>
        window.parent.postMessage(
          { type: SIMULATED_INPUT_MESSAGE, ...input },
          window.location.origin,
        )
    : undefined,
  // En mode simulé, la vibration devient seulement un retour visuel.
  onHaptics: (pattern) =>
    playHaptics(pattern, accessibility.value, {
      vibrate:
        !simulated && typeof navigator.vibrate === 'function'
          ? (p) => navigator.vibrate(p)
          : undefined,
      beep: simulated ? () => undefined : beeper.beep,
      show: (visible) => (hapticsVisible.value = visible),
    }),
});
const { phase, connected, code, error, notice, players, playerId, hostPlayerId, roomState } =
  session;
const { layout, privateValues, accessibility, isHost, currentGameId, paused, devMode } = session;
const { chat, proposals } = session;
// Manette de jeu affichée : la page ne défile pas (PF-CTL-09).
const playing = computed(
  () => phase.value === 'joined' && layout.value !== null && roomState.value === 'in-game',
);

type Menu = 'accessibility' | 'host' | 'account';
const openMenu = ref<Menu | null>(null);
const menuButton = useTemplateRef<InstanceType<typeof AccessibilityButton>>('menuButton');
const hostButton = useTemplateRef<InstanceType<typeof HostButton>>('hostButton');
const accountButton = useTemplateRef<InstanceType<typeof AccountButton>>('accountButton');

const accountsAvailable = ref(false);
const account = ref<PublicAccount | null>(null);

function onAccountUpdate(next: PublicAccount | null): void {
  account.value = next;
  if (next) session.setAccessibility(next.accessibility);
}

// Le focus revient au bouton qui a ouvert le menu, s'il est encore là.
async function closeMenu(): Promise<void> {
  const closed = openMenu.value;
  openMenu.value = null;
  await nextTick();
  const opener =
    closed === 'host'
      ? (hostButton.value ?? menuButton.value)
      : closed === 'account'
        ? (accountButton.value ?? menuButton.value)
        : menuButton.value;
  (opener?.$el as HTMLElement | undefined)?.focus();
}

function toggleMenu(menu: Menu): void {
  if (openMenu.value === menu) void closeMenu();
  else openMenu.value = menu;
}

// room:host-changed : le menu d'hôte suit le rôle.
watch(isHost, (host) => {
  if (!host && openMenu.value === 'host') void closeMenu();
});

function setDevMode(enabled: boolean): void {
  void session.command('room:dev-mode', { enabled });
}

function sendChat(text: string): Promise<string | null> {
  return session.command('chat:send', { text });
}

function sendProfile(profile: { color?: number; shape?: number }): Promise<string | null> {
  return session.command('player:profile', profile);
}

watch(accessibility, (options) => applyAccessibility(options, document.documentElement), {
  immediate: true,
});

// Fonctions du téléphone : plein écran et orientation seulement sur un écran tactile.
// Ni plein écran, ni verrou d'écran, ni orientation en mode simulé.
const touch = !simulated && isTouchDevice();
const wakeLock = createWakeLock(
  simulated ? undefined : (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock,
  () => document.visibilityState === 'visible',
);
const orientationLocked = ref(false);
const orientationTick = ref(0);
// null : le jeu a une grille pour chaque orientation, la manette suit le téléphone.
const forced = computed(() => (layout.value ? forcedOrientation(layout.value) : null));
const screenOrientation = computed(() => {
  void orientationTick.value;
  return orientationMatches('landscape') ? 'landscape' : 'portrait';
});
const showRotate = computed(() => {
  void orientationTick.value;
  return (
    touch && forced.value !== null && !orientationLocked.value && !orientationMatches(forced.value)
  );
});

watch(phase, (value) => void (value === 'joined' ? wakeLock.acquire() : wakeLock.release()), {
  immediate: true,
});

watch(forced, async (orientation) => {
  orientationLocked.value = false;
  if (touch && orientation) orientationLocked.value = await lockOrientation(orientation);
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
  if (!simulated) {
    void fetchMe().then((state) => {
      accountsAvailable.value = state.available;
      account.value = state.account;
    });
  }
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
      <p v-if="sim !== null" class="sim-badge">{{ t.simulated(sim) }}</p>
      <HostButton
        v-if="phase === 'joined' && isHost"
        ref="hostButton"
        :aria-expanded="openMenu === 'host'"
        @click="toggleMenu('host')"
      />
      <AccountButton
        v-if="!simulated"
        ref="accountButton"
        :username="account?.username ?? null"
        :aria-expanded="openMenu === 'account'"
        @click="toggleMenu('account')"
      />
      <AccessibilityButton
        ref="menuButton"
        :aria-expanded="openMenu === 'accessibility'"
        @click="toggleMenu('accessibility')"
      />
    </header>

    <main v-if="openMenu === 'accessibility'" class="app-content">
      <AccessibilityMenu
        :options="accessibility"
        :dev-mode="phase === 'joined' && isHost ? devMode : null"
        @change="session.setAccessibility"
        @dev-mode="setDevMode"
        @close="closeMenu"
      />
    </main>

    <main v-else-if="openMenu === 'account'" class="app-content">
      <AccountMenu
        :available="accountsAvailable"
        :account="account"
        :accessibility="accessibility"
        @update:account="onAccountUpdate"
        @close="closeMenu"
      />
    </main>

    <main v-else-if="openMenu === 'host'" class="app-content">
      <HostMenu
        :players="players"
        :player-id="playerId"
        :room-state="roomState"
        :current-game-id="currentGameId"
        :paused="paused"
        :dev-mode="devMode"
        :run="session.command"
        @close="closeMenu"
      />
    </main>

    <!-- v-show : un menu ne fait pas perdre la saisie en cours ni l'état de la manette. -->
    <div v-show="openMenu === null" class="app-content" :class="{ playing }">
      <main v-if="phase === 'resuming'" class="page">
        <StateIllustration state="reconnecting" />
        <p role="status" class="panel">{{ t.resuming }}</p>
      </main>

      <main v-else-if="phase === 'replaced'" class="page">
        <StateIllustration state="replaced" />
        <div class="panel">
          <h1>{{ t.replaced.title }}</h1>
          <p>{{ t.replaced.text }}</p>
        </div>
        <button class="button" type="button" @click="retry">
          {{ t.replaced.retry }}
        </button>
      </main>

      <template v-else-if="playing && layout">
        <div v-if="showRotate && forced" class="rotate-notice panel">
          <StateIllustration state="orientation" />
          <p role="status">{{ t.layout.rotate[forced] }}</p>
        </div>
        <ControllerLayout
          :layout="layout"
          :private-values="privateValues"
          :screen="screenOrientation"
          :players="players"
          :player-id="playerId"
          :gesture-buttons="accessibility.gestureButtons"
          @input="session.sendInput"
        />
      </template>

      <LobbyView
        v-else-if="phase === 'joined'"
        :players="players"
        :player-id="playerId"
        :host-player-id="hostPlayerId"
        :room-state="roomState"
        :dev-mode="devMode"
        :chat="chat"
        :send-chat="sendChat"
        :send-profile="sendProfile"
        :current-game-id="currentGameId"
        :proposals="proposals"
        :run="session.command"
        @dev-mode="setDevMode"
      />

      <JoinView
        v-else
        :code="code"
        :default-nickname="account?.username ?? ''"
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
  gap: 0.5rem;
  padding: max(0.5rem, env(safe-area-inset-top)) max(0.75rem, env(safe-area-inset-right)) 0 0.75rem;
}
/* Remplace la vibration quand le téléphone ne vibre pas. */
.sim-badge {
  margin: 0 auto 0 0;
  padding: 0.25rem 0.75rem;
  background: var(--surface-glass);
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  font-weight: 700;
  align-self: center;
}
.haptics-on {
  box-shadow: inset 0 0 0 6px var(--color-flame);
}
.rotate-notice {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin: 0.5rem 1rem 0;
  font-weight: 700;
}
.rotate-notice .state-illustration {
  width: 4rem;
  height: 4rem;
}
.app-content {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: none;
}
/* En jeu, la manette tient dans l'écran : un glissement hors d'un contrôle ne fait rien bouger. */
.app-content.playing {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
</style>
