<script setup lang="ts">
import { PLAYER_COLOR_COUNT, PLAYER_SHAPE_COUNT, type PublicPlayer } from '@capslock/protocol';
import { computed, ref, useId } from 'vue';
import { t } from '../i18n/fr';
import PlayerAvatar from './PlayerAvatar.vue';

type Profile = { color?: number; shape?: number };

const props = defineProps<{
  me: PublicPlayer;
  players: PublicPlayer[];
  // Renvoie null si le serveur accepte, sinon le message d'erreur.
  send: (profile: Profile) => Promise<string | null>;
}>();

const id = useId();
const open = ref(false);
const error = ref('');

const others = computed(() => props.players.filter((p) => p.playerId !== props.me.playerId));
const takenShapes = computed(() => new Set(others.value.map((p) => p.shape)));
const takenColors = computed(() => new Set(others.value.map((p) => p.color)));
const shapes = Array.from({ length: PLAYER_SHAPE_COUNT }, (_, index) => index);
const colors = Array.from({ length: PLAYER_COLOR_COUNT }, (_, index) => index);

// Après un refus, les boutons radio sont redessinés pour remontrer le choix actuel.
const revision = ref(0);

async function choose(profile: Profile): Promise<void> {
  const refused = await props.send(profile);
  error.value = refused ?? '';
  if (refused !== null) revision.value += 1;
}
</script>

<template>
  <div class="profile">
    <button
      class="button"
      type="button"
      :aria-expanded="open"
      :aria-controls="`${id}-picker`"
      @click="open = !open"
    >
      {{ open ? t.profile.close : t.profile.open }}
    </button>

    <div v-show="open" :id="`${id}-picker`" :key="revision" class="picker">
      <fieldset>
        <legend>{{ t.profile.shape }}</legend>
        <div class="options">
          <label v-for="shape in shapes" :key="shape" :for="`${id}-shape-${shape}`" class="option">
            <input
              :id="`${id}-shape-${shape}`"
              type="radio"
              :name="`${id}-shape`"
              class="visually-hidden"
              :checked="me.shape === shape"
              :disabled="takenShapes.has(shape)"
              @change="choose({ shape })"
            />
            <PlayerAvatar :color="me.color" :shape="shape" />
            <span class="visually-hidden">
              {{ t.profile.shapes[shape] }}
              <template v-if="takenShapes.has(shape)">({{ t.profile.taken }})</template>
            </span>
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend>{{ t.profile.color }}</legend>
        <div class="options">
          <label v-for="color in colors" :key="color" :for="`${id}-color-${color}`" class="option">
            <input
              :id="`${id}-color-${color}`"
              type="radio"
              :name="`${id}-color`"
              class="visually-hidden"
              :checked="me.color === color"
              :disabled="takenColors.has(color)"
              @change="choose({ color })"
            />
            <PlayerAvatar :color="color" :shape="me.shape" />
            <span class="visually-hidden">
              {{ t.profile.colors[color] }}
              <template v-if="takenColors.has(color)">({{ t.profile.taken }})</template>
            </span>
          </label>
        </div>
      </fieldset>
      <p v-if="error" role="alert" class="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.profile {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
fieldset {
  margin: 0 0 0.75rem;
  padding: 0;
  border: 0;
}
legend {
  margin-bottom: 0.375rem;
  font-weight: 700;
}
.options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
}
.option {
  display: flex;
  padding: 0.125rem;
  border: 3px solid transparent;
  border-radius: 50%;
  cursor: pointer;
}
/* Le choix actuel a un contour, le choix pris est barré : rien ne repose sur la couleur seule. */
.option:has(input:checked) {
  border-color: var(--outline);
}
.option:has(input:focus-visible) {
  outline: 3px solid var(--focus);
  outline-offset: 2px;
}
.option:has(input:disabled) {
  cursor: not-allowed;
  opacity: 0.35;
  background: linear-gradient(
    to top right,
    transparent calc(50% - 2px),
    var(--text-main) calc(50% - 2px),
    var(--text-main) calc(50% + 2px),
    transparent calc(50% + 2px)
  );
}
</style>
