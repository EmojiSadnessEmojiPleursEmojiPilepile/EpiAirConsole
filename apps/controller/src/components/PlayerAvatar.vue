<script setup lang="ts">
import { playerColor } from '@capslock/ui';

// Décoratif : le pseudo est toujours affiché à côté.
defineProps<{ color: number }>();
</script>

<template>
  <svg class="player-avatar" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <rect
      x="3"
      y="3"
      width="34"
      height="34"
      :fill="playerColor(color)"
      stroke="var(--color-bone)"
      stroke-width="4"
    />
  </svg>
</template>

<style scoped>
.player-avatar {
  flex: none;
  width: 2.5rem;
  height: 2.5rem;
}
</style>
