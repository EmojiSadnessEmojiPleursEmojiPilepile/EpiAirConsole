<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { localized } from '../i18n/fr';
import PressButton from './PressButton.vue';

defineProps<{ component: Extract<Component, { kind: 'button' }> }>();
const emit = defineEmits<{ input: [kind: 'down' | 'up'] }>();
</script>

<template>
  <PressButton
    class="button-control"
    :accent="component.accent ?? 0"
    @press="emit('input', 'down')"
    @release="emit('input', 'up')"
  >
    {{ localized(component.label) }}
  </PressButton>
</template>

<style scoped>
.button-control {
  --ks: clamp(4.5rem, 16vmin, 6.5rem);
  width: 100%;
  font-size: 1.25rem;
}
</style>
