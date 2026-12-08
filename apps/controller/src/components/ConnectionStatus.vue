<script setup lang="ts">
import { t } from '../i18n/fr';

defineProps<{ connected: boolean }>();
</script>

<template>
  <!-- La zone reste dans la page : un lecteur d'écran annonce le texte quand il apparaît. -->
  <p role="status" :class="{ 'connection-lost': !connected }">
    <template v-if="!connected">{{ t.connection.lost }}</template>
  </p>
</template>

<style scoped>
.connection-lost {
  padding: 0.5rem 1rem;
  background: var(--color-dried-blood);
  border-bottom: 2px solid var(--outline);
  font-weight: 600;
  text-align: center;
}
</style>
