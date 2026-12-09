<script setup lang="ts">
import { srcset } from '../skin';

// Illustration décorative d'un écran d'état : le texte à côté dit tout.
defineProps<{ state: 'closed' | 'motion' | 'orientation' | 'reconnecting' | 'replaced' }>();
</script>

<template>
  <img class="state-illustration" alt="" :srcset="srcset(`state/${state}`)" />
</template>

<style scoped>
.state-illustration {
  align-self: center;
  width: min(12rem, 45vmin);
  height: min(12rem, 45vmin);
}
</style>
