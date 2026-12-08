<script setup lang="ts">
import { t } from '../i18n/fr';
</script>

<template>
  <button type="button" class="accessibility-button" :aria-label="t.accessibility.open">
    <!-- Pictogramme : une personne, bras ouverts. -->
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="4" r="2.5" />
      <polygon
        points="3,8 21,8 21,10.5 14.5,10.5 14.5,14 17.5,22 14.8,22 12,15.5 9.2,22 6.5,22 9.5,14 9.5,10.5 3,10.5"
      />
    </svg>
  </button>
</template>

<style scoped>
.accessibility-button {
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
