<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { computed, ref, useId } from 'vue';
import { localized, t } from '../i18n/fr';
import { color, keyStyle, srcset } from '../skin';

const props = defineProps<{ component: Extract<Component, { kind: 'choice' }> }>();
const emit = defineEmits<{ input: [kind: 'submit', choiceId: string] }>();

const selected = ref('');
const name = useId();
const accent = computed(() => props.component.accent ?? 0);

function submit(): void {
  if (props.component.choices.some((choice) => choice.id === selected.value)) {
    emit('input', 'submit', selected.value);
  }
}
</script>

<template>
  <form class="choice-control" @submit.prevent="submit">
    <fieldset>
      <legend>{{ localized(component.label) }}</legend>
      <label
        v-for="choice in component.choices"
        :key="choice.id"
        class="choice"
        :for="`${name}-${choice.id}`"
      >
        <input
          :id="`${name}-${choice.id}`"
          v-model="selected"
          class="visually-hidden"
          type="radio"
          :name="name"
          :value="choice.id"
        />
        <!-- La puce choisie change de forme (pleine), pas seulement de couleur. -->
        <img
          class="dot"
          alt=""
          :srcset="
            srcset(selected === choice.id ? `choice/chosen-${color(accent)}` : 'choice/empty')
          "
        />
        {{ localized(choice.label) }}
      </label>
    </fieldset>
    <button class="button" type="submit" :style="keyStyle(accent)" :disabled="selected === ''">
      {{ t.controls.choiceSubmit }}
    </button>
  </form>
</template>

<style scoped>
.choice-control {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
fieldset {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  border: 0;
}
legend {
  margin-bottom: 0.5rem;
  padding: 0.25rem 0.75rem;
  border-radius: var(--radius);
  background: var(--surface-glass);
  font-weight: 700;
}
/* Pastille de verre sombre : le texte clair garde son contraste sur le fond. */
.choice {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: max(var(--touch-target-min), 3.25rem);
  padding: 0.25rem 1rem 0.25rem 0.25rem;
  border: 3px solid transparent;
  border-radius: 999px;
  background: var(--surface-glass);
  font-weight: 700;
}
.choice:has(input:checked) {
  border-color: var(--text-main);
}
.choice:has(input:focus-visible) {
  outline: 3px solid var(--focus);
  outline-offset: 3px;
}
.dot {
  flex: none;
  width: 2.75rem;
  height: 2.75rem;
}
</style>
