<script setup lang="ts">
import { t } from '../i18n/fr';
</script>

<template>
  <button type="button" class="host-button" :aria-label="t.host.open">
    <!-- Pictogramme : une couronne. -->
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <polygon points="3,7 8,12 12,5 16,12 21,7 19,18 5,18" />
      <polygon points="5,19.5 19,19.5 19,21.5 5,21.5" />
    </svg>
  </button>
</template>

<style scoped>
.host-button {
  display: grid;
  place-items: center;
  width: var(--touch-target-min);
  height: var(--touch-target-min);
  border: 2px solid var(--outline);
  border-radius: 50%;
  background: var(--surface-panel);
  color: var(--text-main);
}
svg {
  width: 1.5rem;
  height: 1.5rem;
  fill: currentColor;
}
</style>
