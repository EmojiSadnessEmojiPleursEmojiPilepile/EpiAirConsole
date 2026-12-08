<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { onBeforeUnmount, useId } from 'vue';
import { localized, t } from '../i18n/fr';
import { createContinuousSender, type Vector } from './continuous-sender';
import type { Direction } from './directions';

defineProps<{ component: Extract<Component, { kind: 'touchpad' }> }>();
const emit = defineEmits<{
  input: [kind: 'start' | 'move' | 'end' | 'swipe', data?: Vector | Direction];
}>();

// Un balayage : un geste court et assez long, dans la direction du plus grand déplacement.
const SWIPE_MAX_MS = 600;
const SWIPE_MIN_DISTANCE = 0.2;
const SWIPES: Direction[] = ['up', 'down', 'left', 'right'];

const id = useId();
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

function swipeOf(from: Vector, to: Vector): Direction | null {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN_DISTANCE) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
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
  <div role="group" class="touchpad-control" :aria-label="localized(component.label)">
    <!-- Zone pour le doigt ; les boutons des gestes en dessous en sont l'alternative. -->
    <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -->
    <div
      class="area"
      data-testid="touchpad-area"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerEnd"
      @pointercancel="onPointerEnd"
    ></div>
    <div class="gestures" role="group" :aria-labelledby="`${id}-gestures`">
      <span :id="`${id}-gestures`" class="visually-hidden">{{ t.controls.gestures }}</span>
      <button
        v-for="swipe in SWIPES"
        :key="swipe"
        class="gesture"
        type="button"
        @click="emit('input', 'swipe', swipe)"
      >
        {{ t.controls.swipe[swipe] }}
      </button>
      <button class="gesture" type="button" @click="tap">{{ t.controls.tap }}</button>
    </div>
  </div>
</template>

<style scoped>
.touchpad-control {
  width: clamp(12rem, 45vmin, 20rem);
  max-width: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.area {
  aspect-ratio: 4 / 3;
  border: 3px solid var(--outline);
  border-radius: var(--radius);
  background: var(--surface-panel);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.gestures {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}
.gesture {
  flex: 1 1 auto;
  min-width: var(--touch-target-min);
  min-height: var(--touch-target-min);
  padding: 0.25rem 0.5rem;
  border: 2px solid var(--outline);
  border-radius: var(--radius);
  background: var(--color-poison-violet);
  color: var(--text-main);
  font: inherit;
  font-size: 0.875rem;
}
</style>
