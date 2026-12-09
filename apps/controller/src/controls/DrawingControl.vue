<script setup lang="ts">
import {
  DRAWING_DESCRIPTION_MAX_LENGTH,
  STROKE_MAX_POINTS,
  type Component,
} from '@capslock/protocol';
import { onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue';
import { localized, t } from '../i18n/fr';
import { frameStyle, keyStyle } from '../skin';
import type { Vector } from './continuous-sender';

defineProps<{ component: Extract<Component, { kind: 'drawing' }> }>();
const emit = defineEmits<{
  input: [kind: 'stroke' | 'submit' | 'clear', data?: Vector[] | string];
}>();

// Les points d'un trait partent par paquets toutes les 50 ms (protocole temps réel, section 6).
const STROKE_BATCH_MS = 50;

const id = useId();
const canvas = useTemplateRef<HTMLCanvasElement>('canvas');
const description = ref('');
// Traits déjà dessinés : un changement de taille du canvas l'efface, on les redessine.
const lines: Vector[][] = [];
let batch: Vector[] = [];
// Vrai quand le paquet contient des points pas encore envoyés.
let unsent = false;
let timer: ReturnType<typeof setInterval> | undefined;
let drawing = false;
let resizeObserver: ResizeObserver | undefined;

function context(): CanvasRenderingContext2D | null {
  return canvas.value?.getContext('2d') ?? null;
}

function pointOf(event: PointerEvent): Vector {
  const box = (event.currentTarget as Element).getBoundingClientRect();
  const clamp = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;
  return [
    clamp((event.clientX - box.left) / (box.width || 1)),
    clamp((event.clientY - box.top) / (box.height || 1)),
  ];
}

// Chaque paquet reprend le dernier point du précédent : le jeu relie les paquets d'un même trait.
function flush(): void {
  if (unsent) emit('input', 'stroke', batch);
  unsent = false;
  batch = batch.slice(-1);
}

function draw(from: Vector | undefined, to: Vector): void {
  const ctx = context();
  if (!ctx || !canvas.value) return;
  const { width, height } = canvas.value;
  ctx.strokeStyle = getComputedStyle(canvas.value).color;
  ctx.lineWidth = Math.max(2, width / 100);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo((from ?? to)[0] * width, (from ?? to)[1] * height);
  ctx.lineTo(to[0] * width, to[1] * height);
  ctx.stroke();
}

function redraw(): void {
  for (const line of lines) line.forEach((point, index) => draw(line[index - 1], point));
}

function add(point: Vector): void {
  const line = lines.at(-1)!;
  draw(line.at(-1), point);
  line.push(point);
  batch.push(point);
  unsent = true;
  if (batch.length >= STROKE_MAX_POINTS) flush();
}

function onPointerDown(event: PointerEvent): void {
  if (drawing) return;
  drawing = true;
  (event.currentTarget as Element).setPointerCapture?.(event.pointerId);
  batch = [];
  lines.push([]);
  add(pointOf(event));
  timer = setInterval(flush, STROKE_BATCH_MS);
}

function onPointerMove(event: PointerEvent): void {
  if (drawing) add(pointOf(event));
}

function onPointerEnd(): void {
  if (!drawing) return;
  drawing = false;
  clearInterval(timer);
  timer = undefined;
  flush();
  batch = [];
}

function clear(): void {
  lines.length = 0;
  const ctx = context();
  if (ctx && canvas.value) ctx.clearRect(0, 0, canvas.value.width, canvas.value.height);
  emit('input', 'clear');
}

function submit(): void {
  const text = description.value.trim();
  emit('input', 'submit', text === '' ? undefined : text);
}

function fitCanvas(): void {
  if (!canvas.value) return;
  canvas.value.width = Math.round(canvas.value.clientWidth * devicePixelRatio);
  canvas.value.height = Math.round(canvas.value.clientHeight * devicePixelRatio);
  redraw();
}

onMounted(() => {
  fitCanvas();
  if (typeof ResizeObserver !== 'undefined' && canvas.value) {
    resizeObserver = new ResizeObserver(fitCanvas);
    resizeObserver.observe(canvas.value);
  }
});

onBeforeUnmount(() => {
  clearInterval(timer);
  resizeObserver?.disconnect();
});
</script>

<template>
  <div role="group" class="drawing-control" :aria-label="localized(component.label)">
    <!-- Dessin au doigt ; le champ de description en est l'alternative textuelle. -->
    <!-- eslint-disable-next-line vuejs-accessibility/no-static-element-interactions -->
    <canvas
      ref="canvas"
      class="area frame-skin"
      :style="frameStyle('drawing', component.accent ?? 0)"
      :aria-label="t.controls.drawingArea"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerEnd"
      @pointercancel="onPointerEnd"
    ></canvas>
    <form class="drawing-form" @submit.prevent="submit">
      <label :for="`${id}-description`">
        {{ t.controls.drawingDescription }}
        <input
          :id="`${id}-description`"
          v-model="description"
          type="text"
          :maxlength="DRAWING_DESCRIPTION_MAX_LENGTH"
          autocomplete="off"
        />
      </label>
      <div class="actions">
        <button class="button" type="button" @click="clear">
          {{ t.controls.drawingClear }}
        </button>
        <button class="button" type="submit" :style="keyStyle(component.accent ?? 0)">
          {{ t.controls.drawingSubmit }}
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.drawing-control {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.area {
  /* Assez grand pour dessiner, sans cacher les boutons sous le pli. */
  width: min(100%, 50dvh * 4 / 3);
  align-self: center;
  aspect-ratio: 4 / 3;
  /* Centre blanc du rendu : le trait est sombre. */
  color: var(--color-abyss);
  touch-action: none;
}
.drawing-form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
label {
  padding: 0.5rem 0.75rem;
  border-radius: var(--radius);
  background: var(--surface-glass);
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  font-weight: 700;
}
input {
  min-height: var(--touch-target-min);
  padding: 0.5rem 0.75rem;
  border: 3px solid var(--accent, var(--text-muted));
  border-radius: var(--radius);
  background: var(--surface-glass);
  color: var(--text-main);
  font: inherit;
  font-weight: 400;
}
.actions {
  display: flex;
  gap: 0.5rem;
}
.actions .button {
  flex: 1;
}
</style>
