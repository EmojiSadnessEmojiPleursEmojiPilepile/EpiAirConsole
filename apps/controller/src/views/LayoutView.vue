<script setup lang="ts">
import type { Layout } from '@capslock/protocol';
import { t } from '../i18n/fr';

// Affichage minimal de la disposition : les composants de rendu viennent avec #67.
defineProps<{ layout: Layout }>();
</script>

<template>
  <main class="page">
    <h1 class="visually-hidden">{{ t.layout.title }}</h1>
    <ul class="components" :data-layout="layout.id">
      <li v-for="component in layout.components" :key="component.id" class="panel">
        {{ component.label.fr }}
      </li>
    </ul>
  </main>
</template>

<style scoped>
.components {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
