<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { ref, useId } from 'vue';
import { localized, t } from '../i18n/fr';
import { keyStyle } from '../skin';

defineProps<{ component: Extract<Component, { kind: 'text' }> }>();
const emit = defineEmits<{ input: [kind: 'submit', text: string] }>();

const text = ref('');
const id = useId();

function submit(): void {
  const value = text.value.trim();
  if (value === '') return;
  emit('input', 'submit', value);
  text.value = '';
}
</script>

<template>
  <form class="text-control" @submit.prevent="submit">
    <label :for="id">
      {{ localized(component.label) }}
      <input
        :id="id"
        v-model="text"
        type="text"
        :maxlength="component.maxLength"
        autocomplete="off"
        enterkeyhint="send"
      />
    </label>
    <button
      class="button"
      type="submit"
      :style="keyStyle(component.accent ?? 0)"
      :disabled="text.trim() === ''"
    >
      {{ t.controls.textSubmit }}
    </button>
  </form>
</template>

<style scoped>
.text-control {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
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
  padding: 0.625rem 0.75rem;
  border: 3px solid var(--accent, var(--text-muted));
  border-radius: var(--radius);
  background: var(--surface-glass);
  color: var(--text-main);
  font: inherit;
  font-weight: 400;
}
</style>
