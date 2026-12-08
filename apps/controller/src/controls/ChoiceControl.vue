<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { ref, useId } from 'vue';
import { localized, t } from '../i18n/fr';

const props = defineProps<{ component: Extract<Component, { kind: 'choice' }> }>();
const emit = defineEmits<{ input: [kind: 'submit', choiceId: string] }>();

const selected = ref('');
const name = useId();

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
          type="radio"
          :name="name"
          :value="choice.id"
        />
        {{ localized(choice.label) }}
      </label>
    </fieldset>
    <button class="button" type="submit" :disabled="selected === ''">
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
  padding: 0.75rem;
  border: 2px solid var(--outline);
  border-radius: var(--radius);
}
legend {
  padding: 0 0.25rem;
  font-weight: 700;
}
.choice {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: var(--touch-target-min);
  padding: 0 0.75rem;
  border: 2px solid var(--text-muted);
  border-radius: var(--radius);
  background: var(--surface-panel);
}
.choice:has(input:checked) {
  border-color: var(--focus);
}
input {
  width: 1.5rem;
  height: 1.5rem;
  margin: 0;
  accent-color: var(--focus);
}
</style>
