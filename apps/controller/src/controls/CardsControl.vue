<script setup lang="ts">
import { CARD_RATIO } from '@capslock/assets';
import { assetSrcset, assetUrl, privateValueSchemas, type Component } from '@capslock/protocol';
import { computed, ref, useId, watch } from 'vue';
import { localized, t } from '../i18n/fr';
import { color, srcset } from '../skin';

const props = defineProps<{ component: Extract<Component, { kind: 'cards' }>; value?: unknown }>();
const emit = defineEmits<{ input: [kind: 'select' | 'play', card: string] }>();

const cards = computed(() => privateValueSchemas.cards.safeParse(props.value).data ?? []);
const selected = ref<string | null>(null);
const titleId = useId();
const hintId = useId();
const accent = computed(() => color(props.component.accent ?? 0));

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

// Éventail : chaque carte tourne un peu autour du milieu de la main.
function fan(index: number): Record<string, string> {
  const offset = index - (cards.value.length - 1) / 2;
  return { '--turn': `${offset * 5}deg`, '--drop': `${offset * offset * 0.03}` };
}
</script>

<template>
  <section
    class="cards-control"
    :class="`spread-${component.spread ?? 'hand'}`"
    :style="{ '--ratio': CARD_RATIO }"
    :aria-labelledby="titleId"
  >
    <h2 :id="titleId">{{ localized(component.label) }}</h2>
    <ul v-if="cards.length > 0">
      <li v-for="(card, index) in cards" :key="card.id" :style="fan(index)">
        <button
          type="button"
          class="card"
          :class="{ 'face-down': card.faceDown, selected: selected === card.id }"
          :aria-pressed="selected === card.id"
          :aria-describedby="hintId"
          @click="tap(card.id)"
        >
          <img
            class="background"
            alt=""
            :srcset="srcset(`card/${card.faceDown ? 'back' : 'face'}-${accent}`)"
          />
          <span v-if="card.faceDown" class="visually-hidden">{{ t.controls.cards.faceDown }}</span>
          <template v-else>
            <span class="title" :aria-hidden="card.image ? 'true' : undefined">{{
              card.text
            }}</span>
            <span v-if="card.image" class="art">
              <img :src="assetUrl(card.image)" :srcset="assetSrcset(card.image)" :alt="card.text" />
            </span>
          </template>
        </button>
      </li>
    </ul>
    <p v-else class="empty">{{ t.controls.noCards }}</p>
    <p v-if="cards.length > 0" :id="hintId" class="hint" aria-live="polite">
      {{ selected ? t.controls.cards.selected : t.controls.cards.hint }}
    </p>
  </section>
</template>

<style scoped>
.cards-control {
  --cw: clamp(4.5rem, 22vmin, 8rem);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
}
.spread-single {
  --cw: clamp(8rem, 40vmin, 13rem);
}
h2,
.hint,
.empty {
  padding: 0.25rem 0.75rem;
  border-radius: var(--radius);
  background: var(--surface-glass);
  font-size: 1rem;
}
ul {
  display: flex;
  justify-content: center;
  margin: 0;
  padding: calc(var(--cw) * 0.3) calc(var(--cw) * 0.25) 0.5rem;
  list-style: none;
}
/* Main : les cartes se chevauchent en éventail. */
.spread-hand li {
  margin-inline: calc(var(--cw) * -0.1);
  transform: translateY(calc(var(--cw) * var(--drop))) rotate(var(--turn));
  transform-origin: 50% 100%;
}
.spread-single ul {
  flex-wrap: wrap;
  gap: 0.75rem;
}
.card {
  position: relative;
  display: block;
  width: var(--cw);
  height: calc(var(--cw) * var(--ratio));
  padding: 0;
  border: 0;
  border-radius: 8%;
  background: none;
  color: var(--color-abyss);
  font: inherit;
  transition: transform 0.2s;
}
/* L'ombre est sur l'image : posée sur le bouton, Chromium cache le texte de la carte tournée. */
.background {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 5px 8px rgb(0 0 0 / 60%));
}
/* Face blanche : texte sombre, contraste bien au-dessus de 4,5:1. */
.title {
  position: absolute;
  inset: 6.5% 10% auto;
  display: grid;
  place-items: center;
  min-height: 13%;
  font-weight: 700;
  font-size: calc(var(--cw) * 0.12);
  line-height: 1.1;
  overflow-wrap: anywhere;
}
.card:not(:has(.art)) .title {
  inset: 10%;
  font-size: calc(var(--cw) * 0.13);
}
.art {
  position: absolute;
  inset: 22% 16% 10%;
  display: grid;
  place-items: center;
}
.art img {
  max-width: 100%;
  max-height: 100%;
}
/* Carte choisie : levée, agrandie et entourée, pas seulement colorée. */
.card.selected {
  z-index: 1;
  transform: translateY(calc(var(--cw) * -0.25)) scale(1.05);
}
.card.selected .background {
  filter: drop-shadow(0 0 2px var(--color-bone)) drop-shadow(0 0 2px var(--color-bone))
    drop-shadow(0 0 12px var(--accent, var(--color-bone)));
}
li:has(.selected) {
  z-index: 1;
}
@media (prefers-reduced-motion: reduce) {
  .card {
    transition: none;
  }
}
</style>
