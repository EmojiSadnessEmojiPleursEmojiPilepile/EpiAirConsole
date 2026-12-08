<script setup lang="ts">
import { privateValueSchemas, type Component } from '@capslock/protocol';
import { computed, useId } from 'vue';
import { localized, t } from '../i18n/fr';

const props = defineProps<{ component: Extract<Component, { kind: 'cards' }>; value?: unknown }>();

const cards = computed(() => privateValueSchemas.cards.safeParse(props.value).data ?? []);
const titleId = useId();
</script>

<template>
  <section class="cards-control" :aria-labelledby="titleId">
    <h2 :id="titleId">{{ localized(component.label) }}</h2>
    <ul v-if="cards.length > 0">
      <li v-for="card in cards" :key="card.id" class="card">{{ card.text }}</li>
    </ul>
    <p v-else class="muted">{{ t.controls.noCards }}</p>
  </section>
</template>

<style scoped>
h2 {
  margin-bottom: 0.5rem;
  font-size: 1rem;
}
ul {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.card {
  min-width: 4rem;
  padding: 0.75rem;
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--surface-panel);
}
</style>
