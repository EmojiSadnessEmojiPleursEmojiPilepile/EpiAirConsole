<script setup lang="ts">
import type { GameSource, ServerMessage } from '@capslock/protocol';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import type { Traffic } from '../devtools/message-log';
import { GameSession, type GamePhase, type GameSessionHooks } from '../game/game-session';

const props = defineProps<{
  url: string;
  source: GameSource;
  send: GameSessionHooks['send'];
  state: GameSessionHooks['state'];
  subscribe: (listener: (message: ServerMessage) => void) => () => void;
}>();

const emit = defineEmits<{
  log: [entry: Parameters<GameSessionHooks['onLog']>[0]];
  stopped: [reason: string];
  traffic: [traffic: Traffic];
}>();

const frame = ref<HTMLIFrameElement | null>(null);
const phase = ref<GamePhase>('loading');
let session: GameSession | null = null;
let unsubscribe: (() => void) | null = null;

// Un jeu extérieur n'est pas relu par l'équipe : les joueurs le savent (ADR-0017, ADR-0021).
const banner = computed(() => {
  if (props.source === 'imported') return 'Jeu non vérifié';
  if (props.source === 'local') return 'Jeu local';
  return '';
});

const status = computed(() => {
  if (phase.value === 'loading') return 'Chargement du jeu…';
  if (phase.value === 'paused') return 'Pause';
  return '';
});

onMounted(() => {
  session = new GameSession(
    {
      get contentWindow() {
        return frame.value?.contentWindow ?? null;
      },
    },
    window,
    {
      send: props.send,
      state: props.state,
      onLog: (entry) => emit('log', entry),
      onTraffic: (traffic) => emit('traffic', traffic),
      onPhase: (next) => {
        phase.value = next;
      },
      onStopped: (reason) => emit('stopped', reason),
    },
  );
  session.start();
  unsubscribe = props.subscribe((message) => session?.fromServer(message));
});

onUnmounted(() => {
  unsubscribe?.();
  session?.dispose();
});
</script>

<template>
  <!-- Sans allow-same-origin : le jeu n'a accès ni aux cookies ni au stockage de la console (ADR-0007). -->
  <iframe
    ref="frame"
    class="game-frame"
    :src="url"
    sandbox="allow-scripts"
    title="Jeu en cours"
  ></iframe>
  <p class="game-status" role="status">{{ status }}</p>
  <p v-if="banner" class="game-banner">{{ banner }}</p>
</template>

<style scoped>
.game-frame {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  background: #000;
}
.game-status {
  position: fixed;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  margin: 0;
  padding: 8px 16px;
  border-radius: 8px;
  background: rgb(0 0 0 / 75%);
  color: #fff;
  font-size: 24px;
}
.game-banner {
  position: fixed;
  top: 16px;
  left: 16px;
  margin: 0;
  padding: 8px 16px;
  border: 2px solid #ffb347;
  border-radius: 8px;
  background: rgb(0 0 0 / 80%);
  color: #ffb347;
  font-size: 20px;
  font-weight: bold;
}
.game-status:empty {
  padding: 0;
  background: none;
}
</style>
