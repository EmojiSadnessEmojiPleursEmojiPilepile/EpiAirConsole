<script setup lang="ts">
import { computed } from 'vue';
import { t } from '../i18n/fr';

const props = defineProps<{ username: string | null }>();

const label = computed(() =>
  props.username ? t.account.openConnected(props.username) : t.account.open,
);
</script>

<template>
  <button
    type="button"
    class="account-button"
    :class="{ connected: username !== null }"
    :aria-label="label"
  >
    <!-- Pictogramme : buste de joueur. -->
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5z" />
    </svg>
  </button>
</template>

<style scoped>
.account-button {
  display: grid;
  place-items: center;
  width: var(--touch-target-min);
  height: var(--touch-target-min);
  border: 2px solid var(--outline);
  border-radius: 50%;
  background: var(--surface-panel);
  color: var(--text-main);
  cursor: pointer;
}
.account-button.connected {
  border-color: var(--focus);
}
svg {
  width: 1.5rem;
  height: 1.5rem;
  fill: currentColor;
}
</style>
