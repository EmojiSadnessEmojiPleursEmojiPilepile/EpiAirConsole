<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { localized } from '../i18n/fr';
import PressButton from './PressButton.vue';

defineProps<{ component: Extract<Component, { kind: 'button' }> }>();
const emit = defineEmits<{ input: [kind: 'down' | 'up'] }>();
</script>

<template>
  <PressButton class="button-control" @press="emit('input', 'down')" @release="emit('input', 'up')">
    {{ localized(component.label) }}
  </PressButton>
</template>

<style scoped>
.button-control {
  width: 100%;
  min-width: 6rem;
  min-height: 5rem;
  font-size: 1.25rem;
}
</style>
