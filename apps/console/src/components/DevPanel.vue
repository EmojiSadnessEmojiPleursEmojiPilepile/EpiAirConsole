<script setup lang="ts">
import { ref, watch } from 'vue';
import { forgetSlot, nextSlot, readSlots, simulatorUrl, writeSlots } from '../simulator/simulator';

// Panneau du mode développeur : simulateur de manettes (ADR-0020).
const props = defineProps<{ code: string | null }>();

const slots = ref<number[]>([]);

watch(
  () => props.code,
  (code) => {
    slots.value = code ? readSlots(sessionStorage, code) : [];
  },
  { immediate: true },
);

function save(): void {
  if (props.code) writeSlots(sessionStorage, props.code, slots.value);
}

function add(): void {
  const slot = nextSlot(slots.value);
  if (slot === null) return;
  slots.value = [...slots.value, slot];
  save();
}

function remove(slot: number): void {
  slots.value = slots.value.filter((item) => item !== slot);
  forgetSlot(sessionStorage, slot);
  save();
}
</script>

<template>
  <section class="dev-panel" aria-labelledby="dev-panel-title">
    <h2 id="dev-panel-title">Simulateur de manettes</h2>
    <button class="add" type="button" :disabled="!code || nextSlot(slots) === null" @click="add">
      Ajouter une manette
    </button>
    <div class="controllers">
      <figure v-for="slot in slots" :key="slot" class="controller">
        <iframe
          v-if="code"
          class="simulated-controller"
          :src="simulatorUrl(code, slot)"
          :title="`Manette simulée ${slot}`"
        ></iframe>
        <figcaption>
          <button type="button" @click="remove(slot)">Retirer la manette {{ slot }}</button>
        </figcaption>
      </figure>
    </div>
  </section>
</template>

<style scoped>
.dev-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
h2 {
  margin: 0;
  font-size: 18px;
}
.controllers {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.controller {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0;
}
iframe {
  width: 300px;
  height: 520px;
  border: 2px solid #3a4170;
  border-radius: 12px;
  background: #0b0b0b;
}
button {
  min-height: 44px;
  padding: 8px 16px;
  border: 2px solid #6ea8ff;
  border-radius: 8px;
  background: #23294a;
  color: #fff;
  font: inherit;
  cursor: pointer;
}
button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
button:focus-visible {
  outline: 3px solid #ffb347;
  outline-offset: 2px;
}
.add {
  align-self: flex-start;
}
</style>
