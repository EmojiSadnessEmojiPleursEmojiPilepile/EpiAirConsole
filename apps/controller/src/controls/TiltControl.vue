<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { computed, inject, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { SIMULATED } from '../device/simulated';
import { localized, t } from '../i18n/fr';
import { color, srcset } from '../skin';
import { JOYSTICK_THRESHOLD, createContinuousSender, type Vector } from './continuous-sender';
import { ARROW_POINTS, KEY_DIRECTIONS, vectorOf, type Direction } from './directions';
import PressButton from './PressButton.vue';
import {
  normalizeTilt,
  requestTiltPermission,
  screenTilt,
  tiltSupport,
  type TiltSupport,
} from './tilt';

const props = defineProps<{ component: Extract<Component, { kind: 'tilt' }> }>();
const emit = defineEmits<{ input: [kind: 'move', tilt: Vector] }>();

const AXIS_DIRECTIONS: Record<'horizontal' | 'vertical' | 'both', Direction[]> = {
  horizontal: ['left', 'right'],
  vertical: ['up', 'down'],
  both: ['up', 'left', 'right', 'down'],
};
const axes = computed(() => props.component.axes ?? 'both');
const directions = computed(() => AXIS_DIRECTIONS[axes.value]);
const id = useId();
// Dans le simulateur, des curseurs remplacent le capteur (ADR-0020).
const simulated = inject(SIMULATED, false);
const support = ref<TiltSupport | 'denied' | 'sliders'>(simulated ? 'sliders' : tiltSupport());
const sliders = ref<Vector>([0, 0]);
const tilt = ref<Vector>([0, 0]);
const sender = createContinuousSender((value) => emit('input', 'move', value), {
  threshold: JOYSTICK_THRESHOLD,
});
sender.reset([0, 0]);
const held = new Set<Direction>();
let neutral: Vector | null = null;
let listening = false;

// [avant/arrière, gauche/droite] : l'axe que le jeu n'a pas demandé reste à 0.
function onAxes([forward, side]: Vector): Vector {
  if (axes.value === 'horizontal') return [0, side];
  if (axes.value === 'vertical') return [forward, 0];
  return [forward, side];
}

function send(value: Vector): void {
  tilt.value = onAxes(value);
  sender.update(tilt.value);
}

function onOrientation(event: DeviceOrientationEvent): void {
  if (event.beta === null || event.gamma === null || held.size > 0) return;
  const angles = screenTilt(event.beta, event.gamma, screen.orientation?.angle ?? 0);
  neutral ??= angles;
  send(normalizeTilt(angles, neutral));
}

function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('deviceorientation', onOrientation);
}

async function allow(): Promise<void> {
  if (await requestTiltPermission()) {
    support.value = 'ready';
    listen();
  } else {
    support.value = 'denied';
  }
}

function slide(axis: 0 | 1, event: Event): void {
  const next: Vector = [...sliders.value];
  next[axis] = Number((event.target as HTMLInputElement).value);
  sliders.value = next;
  send(next);
}

// La position actuelle devient la position de repos.
function recenter(): void {
  neutral = null;
  send([0, 0]);
  sender.flush();
}

// Alternative tactile : les boutons donnent [avant/arrière, gauche/droite], comme le capteur.
function press(direction: Direction): void {
  if (held.has(direction)) return;
  held.add(direction);
  const [x, y] = vectorOf(held);
  send([y, x]);
  sender.flush();
}

function unpress(direction: Direction): void {
  if (!held.delete(direction)) return;
  const [x, y] = vectorOf(held);
  send([y, x]);
  sender.flush();
}

function onKey(event: KeyboardEvent, pressed: boolean): void {
  const direction = KEY_DIRECTIONS[event.key];
  if (!direction) return;
  event.preventDefault();
  if (pressed) press(direction);
  else unpress(direction);
}

onMounted(() => {
  if (support.value === 'ready') listen();
});

onBeforeUnmount(() => {
  window.removeEventListener('deviceorientation', onOrientation);
  sender.reset();
});
</script>

<template>
  <div role="group" class="tilt-control" :aria-label="localized(component.label)">
    <div v-if="support === 'permission'" class="permission panel">
      <img class="illustration" alt="" :srcset="srcset('state/motion')" />
      <p>{{ t.controls.tilt.allowText }}</p>
      <button class="button" type="button" @click="allow">{{ t.controls.tilt.allow }}</button>
    </div>
    <fieldset v-else-if="support === 'sliders'" class="sliders">
      <legend>{{ t.controls.tilt.sliders }}</legend>
      <label v-if="axes !== 'horizontal'" :for="`${id}-forward`" class="slider">
        {{ t.controls.tilt.forwardBack }}
        <input
          :id="`${id}-forward`"
          type="range"
          min="-1"
          max="1"
          step="0.05"
          :value="sliders[0]"
          @input="slide(0, $event)"
        />
      </label>
      <label v-if="axes !== 'vertical'" :for="`${id}-side`" class="slider">
        {{ t.controls.tilt.leftRight }}
        <input
          :id="`${id}-side`"
          type="range"
          min="-1"
          max="1"
          step="0.05"
          :value="sliders[1]"
          @input="slide(1, $event)"
        />
      </label>
    </fieldset>
    <p v-else-if="support === 'denied' || support === 'none'" class="notice">
      {{ t.controls.tilt.unavailable }}
    </p>

    <div class="pad">
      <img class="layer" alt="" :srcset="srcset(`tilt/${axes}-${color(component.accent ?? 0)}`)" />
      <img
        class="layer bubble"
        :class="`travel-${axes}`"
        alt=""
        :srcset="srcset(`tilt/bubble-${axes}`)"
        :style="{ '--x': tilt[1], '--y': tilt[0] }"
      />
      <PressButton
        v-for="direction in directions"
        :key="direction"
        class="edge"
        :class="`edge-${direction}`"
        :aria-label="t.controls.tilt.directions[direction]"
        @keydown="onKey($event, true)"
        @keyup="onKey($event, false)"
        @press="press(direction)"
        @release="unpress(direction)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <polygon :points="ARROW_POINTS[direction]" />
        </svg>
      </PressButton>
    </div>
    <button v-if="support === 'ready'" class="button" type="button" @click="recenter">
      {{ t.controls.tilt.recenter }}
    </button>
  </div>
</template>

<style scoped>
.tilt-control {
  --size: clamp(10rem, 42vmin, 15rem);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}
.permission {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  max-width: 20rem;
  text-align: center;
}
.illustration {
  width: min(10rem, 40vmin);
  height: min(10rem, 40vmin);
}
.sliders {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  width: 100%;
  max-width: 20rem;
  margin: 0;
  border: 0;
  border-radius: var(--radius);
  background: var(--surface-glass);
}
.slider {
  display: flex;
  flex-direction: column;
}
.sliders input {
  min-height: var(--touch-target-min);
  accent-color: var(--accent, var(--focus));
}
.notice {
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-radius: var(--radius);
  background: var(--surface-glass);
}
/* Niveau et bulle au même cadrage. La vue est penchée : la course verticale vaut 93 %. */
.pad {
  position: relative;
  width: var(--size);
  height: var(--size);
}
.layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.bubble {
  --travel: 0.25;
  transform: translate(
    calc(var(--x) * var(--size) * var(--travel)),
    calc(var(--y) * var(--size) * var(--travel) * 0.93)
  );
}
.travel-horizontal,
.travel-vertical {
  --travel: 0.3;
}
/* Boutons du bord : verre sombre, flèche claire. */
.edge {
  position: absolute;
  display: grid;
  place-items: center;
  background: var(--surface-glass);
  border-radius: 50%;
}
.edge-up {
  top: 0;
  left: calc(50% - var(--touch-target-min) / 2);
}
.edge-down {
  bottom: 0;
  left: calc(50% - var(--touch-target-min) / 2);
}
.edge-left {
  left: 0;
  top: calc(50% - var(--touch-target-min) / 2);
}
.edge-right {
  right: 0;
  top: calc(50% - var(--touch-target-min) / 2);
}
svg {
  width: 1.25rem;
  height: 1.25rem;
  fill: var(--text-main);
}
</style>
