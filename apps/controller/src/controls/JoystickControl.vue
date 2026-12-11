<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { computed, inject, onBeforeUnmount, ref } from 'vue';
import { localized, t } from '../i18n/fr';
import { GESTURE_BUTTONS } from '../layout/gesture-buttons';
import { color, srcset } from '../skin';
import { JOYSTICK_THRESHOLD, createContinuousSender, type Vector } from './continuous-sender';
import { ARROW_POINTS, KEY_DIRECTIONS, vectorOf, type Direction } from './directions';
import PressButton from './PressButton.vue';

defineProps<{ component: Extract<Component, { kind: 'joystick' }> }>();
const emit = defineEmits<{ input: [kind: 'move' | 'release', vector?: Vector] }>();

const DIRECTIONS: Direction[] = ['up', 'left', 'right', 'down'];
// Sans l'option « Boutons à la place des gestes », les flèches ne se touchent pas : elles restent
// pour le clavier et le lecteur d'écran, hors de la zone du doigt.
const gestureButtons = inject(
  GESTURE_BUTTONS,
  computed(() => false),
);
const knob = ref<Vector>([0, 0]);
const sender = createContinuousSender((vector) => emit('input', 'move', vector), {
  threshold: JOYSTICK_THRESHOLD,
});
// Au repos au centre : un toucher sous le seuil n'envoie rien.
sender.reset([0, 0]);
const held = new Set<Direction>();
// Point où le doigt s'est posé et rayon de la base : le joystick part de ce point, pas du centre.
let origin: { x: number; y: number; radius: number } | null = null;

function move(vector: Vector): void {
  knob.value = vector;
  sender.update(vector);
}

function release(): void {
  knob.value = [0, 0];
  sender.reset([0, 0]);
  emit('input', 'release');
}

// Déplacement du doigt depuis son point de départ, ramené dans le cercle unité.
function vectorFrom(event: PointerEvent, from: NonNullable<typeof origin>): Vector {
  const x = (event.clientX - from.x) / from.radius;
  const y = (event.clientY - from.y) / from.radius;
  const length = Math.hypot(x, y);
  return length > 1 ? [x / length, y / length] : [x, y];
}

// Le joystick reste au centre là où le doigt se pose, puis suit son déplacement.
function onPointerDown(event: PointerEvent): void {
  const box = (event.currentTarget as Element).getBoundingClientRect();
  origin = { x: event.clientX, y: event.clientY, radius: box.width / 2 || 1 };
  (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
}

function onPointerMove(event: PointerEvent): void {
  if (origin) move(vectorFrom(event, origin));
}

function onPointerEnd(): void {
  if (!origin) return;
  origin = null;
  sender.flush();
  release();
}

// Alternative accessible : les boutons du bord, ou les flèches du clavier, comme une croix.
function press(direction: Direction): void {
  if (held.has(direction)) return;
  held.add(direction);
  move(vectorOf(held));
  sender.flush();
}

function unpress(direction: Direction): void {
  if (!held.delete(direction)) return;
  if (held.size === 0) return release();
  move(vectorOf(held));
  sender.flush();
}

function onKeyDown(event: KeyboardEvent): void {
  const direction = KEY_DIRECTIONS[event.key];
  if (!direction) return;
  event.preventDefault();
  press(direction);
}

function onKeyUp(event: KeyboardEvent): void {
  const direction = KEY_DIRECTIONS[event.key];
  if (!direction) return;
  event.preventDefault();
  unpress(direction);
}

onBeforeUnmount(() => sender.reset());
</script>

<template>
  <div
    role="group"
    class="joystick-control"
    :class="{ 'edges-hidden': !gestureButtons }"
    :aria-label="localized(component.label)"
  >
    <!-- Zone à glisser pour le doigt ; les boutons du bord donnent la même commande au clavier,
         au lecteur d'écran et, avec l'option, au toucher. -->
    <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -->
    <div
      class="base"
      data-testid="joystick-base"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerEnd"
      @pointercancel="onPointerEnd"
      @lostpointercapture="onPointerEnd"
    >
      <img class="layer" alt="" :srcset="srcset('joystick/base')" />
      <img
        class="layer knob"
        alt=""
        :srcset="srcset(`joystick/stick-${color(component.accent ?? 0)}`)"
        :style="{ '--x': knob[0], '--y': knob[1] }"
      />
      <PressButton
        v-for="direction in DIRECTIONS"
        :key="direction"
        class="edge"
        :class="`edge-${direction}`"
        :aria-label="t.controls.directions[direction]"
        @pointerdown.stop
        @keydown="onKeyDown"
        @keyup="onKeyUp"
        @press="press(direction)"
        @release="unpress(direction)"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <polygon :points="ARROW_POINTS[direction]" />
        </svg>
      </PressButton>
    </div>
  </div>
</template>

<style scoped>
.joystick-control {
  --base: clamp(10rem, 42vmin, 15rem);
  display: flex;
  justify-content: center;
}
/* Socle et manche au même cadrage. La vue est penchée : la course verticale vaut 93 %. */
.base {
  position: relative;
  width: var(--base);
  height: var(--base);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.knob {
  transform: translate(
    calc(var(--x) * var(--base) * 0.17),
    calc(var(--y) * var(--base) * 0.17 * 0.93)
  );
}
/* Sans l'option : boutons retirés de la zone du doigt, visibles seulement au focus clavier. */
.edges-hidden .edge:not(:focus-visible) {
  width: 1px;
  min-width: 0;
  height: 1px;
  min-height: 0;
  overflow: hidden;
  clip-path: inset(50%);
}
/* Boutons du bord : verre sombre, flèche claire, sans couvrir le manche. */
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
