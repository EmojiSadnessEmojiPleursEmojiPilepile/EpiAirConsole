<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { computed } from 'vue';
import { localized, t } from '../i18n/fr';
import PressButton from './PressButton.vue';

type Direction = 'up' | 'down' | 'left' | 'right';

const props = defineProps<{ component: Extract<Component, { kind: 'dpad' }> }>();
const emit = defineEmits<{ input: [kind: 'down' | 'up', direction: Direction] }>();

const AXES: Record<'horizontal' | 'vertical' | 'both', Direction[]> = {
  horizontal: ['left', 'right'],
  vertical: ['up', 'down'],
  both: ['up', 'left', 'right', 'down'],
};
const KEYS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};
// Triangle pointé vers la direction, dans un carré de 24 × 24.
const ARROWS: Record<Direction, string> = {
  up: '12,4 21,19 3,19',
  down: '3,5 21,5 12,20',
  left: '4,12 19,3 19,21',
  right: '5,3 20,12 5,21',
};

const directions = computed(() => AXES[props.component.axes]);
const heldKeys = new Set<Direction>();

// Les flèches du clavier jouent la croix entière, quel que soit le bouton qui a le focus.
function onKeyDown(event: KeyboardEvent): void {
  const direction = KEYS[event.key];
  if (!direction || !directions.value.includes(direction)) return;
  event.preventDefault();
  if (heldKeys.has(direction)) return;
  heldKeys.add(direction);
  emit('input', 'down', direction);
}

function onKeyUp(event: KeyboardEvent): void {
  const direction = KEYS[event.key];
  if (!direction || !heldKeys.delete(direction)) return;
  event.preventDefault();
  emit('input', 'up', direction);
}
</script>

<template>
  <div
    role="group"
    class="dpad-control"
    :class="`axes-${component.axes}`"
    :aria-label="localized(component.label)"
  >
    <PressButton
      v-for="direction in directions"
      :key="direction"
      :class="`direction-${direction}`"
      :aria-label="t.controls.directions[direction]"
      @keydown="onKeyDown"
      @keyup="onKeyUp"
      @press="emit('input', 'down', direction)"
      @release="emit('input', 'up', direction)"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <polygon :points="ARROWS[direction]" />
      </svg>
    </PressButton>
  </div>
</template>

<style scoped>
.dpad-control {
  /* La taille suit l'écran, sans descendre sous la cible tactile minimale. */
  --pad: clamp(var(--touch-target-min), 15vmin, 4.5rem);
  display: grid;
  grid-template-areas:
    '. up .'
    'left . right'
    '. down .';
  grid-template-columns: repeat(3, var(--pad));
  grid-template-rows: repeat(3, var(--pad));
  gap: 0.25rem;
  justify-content: center;
}
.dpad-control.axes-horizontal {
  grid-template-areas: 'left right';
  grid-template-rows: var(--pad);
  grid-template-columns: repeat(2, calc(var(--pad) * 1.5));
}
.dpad-control.axes-vertical {
  grid-template-areas: 'up' 'down';
  grid-template-columns: calc(var(--pad) * 1.5);
  grid-template-rows: repeat(2, var(--pad));
}
.direction-up {
  grid-area: up;
}
.direction-down {
  grid-area: down;
}
.direction-left {
  grid-area: left;
}
.direction-right {
  grid-area: right;
}
svg {
  width: 1.75rem;
  height: 1.75rem;
  fill: var(--text-main);
}
</style>
