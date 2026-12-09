<script setup lang="ts">
import { computed, ref } from 'vue';
import { keyStyle } from '../skin';

// accent : la touche prend le rendu de cette couleur ; sans accent, le parent donne l'apparence.
const props = defineProps<{ accent?: number }>();
const skin = computed(() => (props.accent === undefined ? undefined : keyStyle(props.accent)));
const emit = defineEmits<{ press: []; release: [] }>();
const held = ref(false);
let pressedByPointer = false;

function press(): void {
  if (held.value) return;
  held.value = true;
  emit('press');
}

function release(): void {
  if (!held.value) return;
  held.value = false;
  emit('release');
}

function onPointerDown(event: PointerEvent): void {
  pressedByPointer = true;
  // Le relâchement arrive même si le doigt glisse hors du bouton.
  (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
  press();
}

// Geste annulé (défilement, appel) : aucun « click » ne suivra.
function cancel(): void {
  pressedByPointer = false;
  release();
}

function isPressKey(event: KeyboardEvent): boolean {
  return event.key === ' ' || event.key === 'Enter';
}

function onKeyDown(event: KeyboardEvent): void {
  if (!isPressKey(event)) return;
  event.preventDefault();
  if (!event.repeat) press();
}

function onKeyUp(event: KeyboardEvent): void {
  if (!isPressKey(event)) return;
  event.preventDefault();
  release();
}

// VoiceOver et TalkBack activent un bouton par un seul « click » : appui puis relâchement.
function onClick(): void {
  if (pressedByPointer) {
    pressedByPointer = false;
    return;
  }
  press();
  release();
}
</script>

<template>
  <button
    type="button"
    class="press-button"
    :class="{ held, 'key-skin': skin }"
    :style="skin"
    @pointerdown="onPointerDown"
    @pointerup="release"
    @pointercancel="cancel"
    @lostpointercapture="release"
    @keydown="onKeyDown"
    @keyup="onKeyUp"
    @blur="release"
    @click="onClick"
    @contextmenu.prevent
  >
    <span v-if="skin" class="key-label"><slot /></span>
    <slot v-else />
  </button>
</template>

<style scoped>
.press-button {
  min-width: var(--touch-target-min);
  min-height: var(--touch-target-min);
  font: inherit;
  font-weight: 700;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
/* Sans rendu de touche : bouton transparent posé sur le rendu du parent (croix, joystick). */
.press-button:not(.key-skin) {
  padding: 0;
  border: 0;
  border-radius: var(--radius);
  background: none;
  color: var(--text-main);
}
</style>
