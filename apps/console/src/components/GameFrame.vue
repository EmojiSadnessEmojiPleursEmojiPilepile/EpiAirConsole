<script setup lang="ts">
import type { ServerMessage } from '@capslock/protocol';
import { onMounted, onUnmounted, ref } from 'vue';
import { GameBridge, type GameBridgeHooks } from '../game/game-bridge';

const props = defineProps<{
  gameId: string;
  send: GameBridgeHooks['send'];
  state: GameBridgeHooks['state'];
  subscribe: (listener: (message: ServerMessage) => void) => () => void;
}>();

const emit = defineEmits<{
  ready: [];
  log: [entry: Parameters<GameBridgeHooks['onLog']>[0]];
}>();

const frame = ref<HTMLIFrameElement | null>(null);
let bridge: GameBridge | null = null;
let unsubscribe: (() => void) | null = null;

onMounted(() => {
  bridge = new GameBridge(
    {
      get contentWindow() {
        return frame.value?.contentWindow ?? null;
      },
    },
    window,
    {
      send: props.send,
      state: props.state,
      onReady: () => emit('ready'),
      onLog: (entry) => emit('log', entry),
    },
  );
  bridge.start();
  unsubscribe = props.subscribe((message) => void bridge?.fromServer(message));
});

onUnmounted(() => {
  unsubscribe?.();
  bridge?.stop();
});
</script>

<template>
  <!-- Sans allow-same-origin : le jeu n'a accès ni aux cookies ni au stockage de la console (ADR-0007). -->
  <iframe
    ref="frame"
    class="game-frame"
    :src="`/games/${encodeURIComponent(gameId)}/`"
    sandbox="allow-scripts"
    title="Jeu en cours"
  ></iframe>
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
</style>
