<script setup lang="ts">
import type { Component, SwipeDirection } from '@capslock/protocol';
import { computed, inject, onBeforeUnmount } from 'vue';
import { localized, t } from '../i18n/fr';
import { GESTURE_BUTTONS } from '../layout/gesture-buttons';
import { frameStyle } from '../skin';
import { createContinuousSender, type Vector } from './continuous-sender';

const props = defineProps<{ component: Extract<Component, { kind: 'touchpad' }> }>();
const emit = defineEmits<{
  input: [kind: 'start' | 'move' | 'end' | 'swipe', data?: Vector | SwipeDirection];
}>();

// Un balayage : un geste court et assez long, dans le plus proche des 8 secteurs de 45°.
const SWIPE_MAX_MS = 600;
const SWIPE_MIN_DISTANCE = 0.2;
// Secteurs dans le sens des aiguilles d'une montre depuis la droite (axe y vers le bas).
const SECTORS: SwipeDirection[] = [
  'right',
  'down-right',
  'down',
  'down-left',
  'left',
  'up-left',
  'up',
  'up-right',
];
// Grille 3 × 3 de l'option d'accessibilité, lue ligne par ligne ; null : le toucher au centre.
const GRID: (SwipeDirection | null)[] = [
  'up-left',
  'up',
  'up-right',
  'left',
  null,
  'right',
  'down-left',
  'down',
  'down-right',
];
// Flèche vers le haut avec une tige : lisible une fois tournée en diagonale (carré de 24 × 24).
const ARROW = '12,2 21,11 15,11 15,22 9,22 9,11 3,11';
// Rotation de la flèche « haut » pour chaque direction.
const ROTATIONS: Record<SwipeDirection, number> = {
  up: 0,
  'up-right': 45,
  right: 90,
  'down-right': 135,
  down: 180,
  'down-left': 225,
  left: 270,
  'up-left': 315,
};

const gestureButtons = inject(
  GESTURE_BUTTONS,
  computed(() => false),
);
const label = computed(() => localized(props.component.label));
const sender = createContinuousSender((point) => emit('input', 'move', point));
let gesture: { start: Vector; last: Vector; startedAt: number } | null = null;

function pointOf(event: PointerEvent): Vector {
  const box = (event.currentTarget as Element).getBoundingClientRect();
  const clamp = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;
  return [
    clamp((event.clientX - box.left) / (box.width || 1)),
    clamp((event.clientY - box.top) / (box.height || 1)),
  ];
}

function swipeOf(from: Vector, to: Vector): SwipeDirection | null {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (Math.hypot(dx, dy) < SWIPE_MIN_DISTANCE) return null;
  const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return SECTORS[(sector + 8) % 8]!;
}

function onPointerDown(event: PointerEvent): void {
  if (gesture) return;
  (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
  const point = pointOf(event);
  gesture = { start: point, last: point, startedAt: performance.now() };
  sender.reset(point);
  emit('input', 'start', point);
}

function onPointerMove(event: PointerEvent): void {
  if (!gesture) return;
  gesture.last = pointOf(event);
  sender.update(gesture.last);
}

function onPointerEnd(event: PointerEvent): void {
  if (!gesture) return;
  if (event.type === 'pointerup') {
    gesture.last = pointOf(event);
    sender.update(gesture.last);
  }
  const { start, last, startedAt } = gesture;
  gesture = null;
  sender.flush();
  sender.reset();
  emit('input', 'end');
  const swipe = performance.now() - startedAt <= SWIPE_MAX_MS ? swipeOf(start, last) : null;
  if (swipe && event.type === 'pointerup') emit('input', 'swipe', swipe);
}

function tap(): void {
  emit('input', 'start', [0.5, 0.5]);
  emit('input', 'end');
}

onBeforeUnmount(() => sender.reset());
</script>

<template>
  <div role="group" class="touchpad-control" :aria-label="label">
    <!-- Option d'accessibilité : un bouton par direction à la place des gestes. -->
    <div v-if="gestureButtons" class="gesture-grid" data-testid="touchpad-buttons">
      <template v-for="direction in GRID" :key="direction ?? 'tap'">
        <button
          v-if="direction"
          class="gesture button"
          type="button"
          :aria-label="t.controls.swipe[direction]"
          @click="emit('input', 'swipe', direction)"
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            :style="{ transform: `rotate(${ROTATIONS[direction]}deg)` }"
          >
            <polygon :points="ARROW" />
          </svg>
        </button>
        <button
          v-else
          class="gesture button"
          type="button"
          :aria-label="t.controls.tap"
          @click="tap"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="6" />
          </svg>
        </button>
      </template>
    </div>
    <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -->
    <div
      v-else
      class="area frame-skin"
      :style="frameStyle('touchpad', component.accent ?? 0)"
      data-testid="touchpad-area"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerEnd"
      @pointercancel="onPointerEnd"
    ></div>
  </div>
</template>

<style scoped>
/* La zone remplit sa case : le jeu règle sa taille avec la grille. */
.touchpad-control {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
}
.area {
  flex: 1;
  min-height: 6rem;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.gesture-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(var(--touch-target-min), 1fr));
  gap: 0.375rem;
}
.gesture {
  --ks: var(--touch-target-min);
  width: 100%;
  min-height: var(--touch-target-min);
  padding: 0.25rem;
}
svg {
  width: 1.5rem;
  height: 1.5rem;
  fill: currentColor;
}
</style>
