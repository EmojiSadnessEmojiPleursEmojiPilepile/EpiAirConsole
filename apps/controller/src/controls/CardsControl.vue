<script setup lang="ts">
import { assetSrcset, assetUrl, privateValueSchemas, type Component } from '@capslock/protocol';
import { computed, ref, useId, watch } from 'vue';
import { localized, t } from '../i18n/fr';

const props = defineProps<{ component: Extract<Component, { kind: 'cards' }>; value?: unknown }>();
const emit = defineEmits<{ input: [kind: 'select' | 'play', card: string] }>();

const cards = computed(() => privateValueSchemas.cards.safeParse(props.value).data ?? []);
const selected = ref<string | null>(null);
const titleId = useId();
const hintId = useId();

// La carte choisie n'est plus dans la main : le choix est oublié.
watch(cards, (list) => {
  if (!list.some((card) => card.id === selected.value)) selected.value = null;
});

// Premier appui : choisir la carte. Second appui sur la même carte : la jouer.
function tap(id: string): void {
  if (selected.value === id) {
    selected.value = null;
    emit('input', 'play', id);
    return;
  }
  selected.value = id;
  emit('input', 'select', id);
}
</script>

<template>
  <section
    class="cards-control"
    :class="`spread-${component.spread ?? 'hand'}`"
    :aria-labelledby="titleId"
  >
    <h2 :id="titleId">{{ localized(component.label) }}</h2>
    <ul v-if="cards.length > 0">
      <li v-for="card in cards" :key="card.id">
        <button
          type="button"
          class="card"
          :class="{ 'face-down': card.faceDown, selected: selected === card.id }"
          :aria-pressed="selected === card.id"
          :aria-describedby="hintId"
          @click="tap(card.id)"
        >
          <span v-if="card.faceDown">{{ t.controls.cards.faceDown }}</span>
          <img
            v-else-if="card.image"
            :src="assetUrl(card.image)"
            :srcset="assetSrcset(card.image)"
            :alt="card.text"
          />
          <span v-else>{{ card.text }}</span>
        </button>
      </li>
    </ul>
    <p v-else class="muted">{{ t.controls.noCards }}</p>
    <p v-if="cards.length > 0" :id="hintId" class="hint" aria-live="polite">
      {{ selected ? t.controls.cards.selected : t.controls.cards.hint }}
    </p>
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
.spread-single ul {
  justify-content: center;
}
.card {
  display: grid;
  place-items: center;
  min-width: max(4rem, var(--touch-target-min));
  min-height: 5.5rem;
  padding: 0.5rem;
  border: 3px solid var(--accent, var(--outline));
  border-radius: var(--radius);
  background: var(--surface-panel);
  color: var(--text-main);
  font: inherit;
}
.spread-single .card {
  min-width: 8rem;
  min-height: 11rem;
}
.card img {
  max-width: 100%;
  max-height: 100%;
}
/* Carte choisie : levée et contour épais, pas seulement une couleur. */
.card.selected {
  border-width: 5px;
  transform: translateY(-0.5rem);
}
.card.face-down {
  background: repeating-linear-gradient(45deg, var(--surface-panel) 0 6px, transparent 6px 12px);
}
.hint {
  margin: 0.5rem 0 0;
  font-size: 0.875rem;
}
@media (prefers-reduced-motion: reduce) {
  .card.selected {
    transform: none;
  }
}
</style>
