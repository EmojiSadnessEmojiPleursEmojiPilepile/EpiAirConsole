<script setup lang="ts">
import { ref } from 'vue';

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
    :class="{ held }"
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
    <slot />
  </button>
</template>

<style scoped>
.press-button {
  min-width: var(--touch-target-min);
  min-height: var(--touch-target-min);
  border: 3px solid var(--accent, var(--outline));
  border-radius: var(--radius);
  background: var(--action-main);
  color: var(--text-main);
  font: inherit;
  font-weight: 700;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
.press-button.held {
  background: var(--color-dried-blood);
  border-color: var(--focus);
}
</style>
