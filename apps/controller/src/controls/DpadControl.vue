<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { computed, reactive } from 'vue';
import { localized, t } from '../i18n/fr';
import { color, srcset } from '../skin';
import { KEY_DIRECTIONS, type Direction } from './directions';
import PressButton from './PressButton.vue';

const props = defineProps<{ component: Extract<Component, { kind: 'dpad' }> }>();
const emit = defineEmits<{ input: [kind: 'down' | 'up', direction: Direction] }>();

const AXES: Record<'horizontal' | 'vertical' | 'both', Direction[]> = {
  horizontal: ['left', 'right'],
  vertical: ['up', 'down'],
  both: ['up', 'left', 'right', 'down'],
};

const directions = computed(() => AXES[props.component.axes]);
const heldKeys = new Set<Direction>();
// Flèches enfoncées (doigt ou clavier) : leur rendu passe à « appuyé ».
const pressed = reactive(new Set<Direction>());
const accent = computed(() => color(props.component.accent ?? 0));

function arrow(direction: Direction): string {
  return `dpad/${direction}-${pressed.has(direction) ? 'pressed' : 'rest'}-${accent.value}`;
}

function down(direction: Direction): void {
  pressed.add(direction);
  emit('input', 'down', direction);
}

function up(direction: Direction): void {
  pressed.delete(direction);
  emit('input', 'up', direction);
}

// Les flèches du clavier jouent la croix entière, quel que soit le bouton qui a le focus.
function onKeyDown(event: KeyboardEvent): void {
  const direction = KEY_DIRECTIONS[event.key];
  if (!direction || !directions.value.includes(direction)) return;
  event.preventDefault();
  if (heldKeys.has(direction)) return;
  heldKeys.add(direction);
  down(direction);
}

function onKeyUp(event: KeyboardEvent): void {
  const direction = KEY_DIRECTIONS[event.key];
  if (!direction || !heldKeys.delete(direction)) return;
  event.preventDefault();
  up(direction);
}
</script>

<template>
  <div
    role="group"
    class="dpad-control"
    :class="`axes-${component.axes}`"
    :aria-label="localized(component.label)"
  >
    <img class="layer" alt="" :srcset="srcset(`dpad/base-${component.axes}`)" />
    <img
      v-for="direction in directions"
      :key="`image-${direction}`"
      class="layer"
      alt=""
      :srcset="srcset(arrow(direction))"
    />
    <PressButton
      v-for="direction in directions"
      :key="direction"
      class="arrow"
      :class="`direction-${direction}`"
      :aria-label="t.controls.directions[direction]"
      @keydown="onKeyDown"
      @keyup="onKeyUp"
      @press="down(direction)"
      @release="up(direction)"
    />
  </div>
</template>

<style scoped>
/* Rendus empilés au même cadrage ; les boutons transparents couvrent chaque flèche. */
.dpad-control {
  --size: clamp(9rem, 40vmin, 15rem);
  position: relative;
  width: var(--size);
  height: var(--size);
  margin: 0 auto;
}
.layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.arrow {
  position: absolute;
}
.direction-up {
  left: 34%;
  top: 4%;
  width: 32%;
  height: 36%;
}
.direction-down {
  left: 34%;
  top: 56%;
  width: 32%;
  height: 36%;
}
.direction-left {
  left: 6%;
  top: 32%;
  width: 36%;
  height: 32%;
}
.direction-right {
  left: 58%;
  top: 32%;
  width: 36%;
  height: 32%;
}
</style>
