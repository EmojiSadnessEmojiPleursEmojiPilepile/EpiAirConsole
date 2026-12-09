<script setup lang="ts">
import { privateValueSchemas, type Component } from '@capslock/protocol';
import { computed } from 'vue';
import { localized } from '../i18n/fr';

const props = defineProps<{ component: Extract<Component, { kind: 'label' }>; value?: unknown }>();

// Un message privé remplace le texte de la disposition.
const text = computed(() => {
  const value = privateValueSchemas.label.safeParse(props.value);
  if (value.success) return value.data;
  return props.component.text ? localized(props.component.text) : '';
});
</script>

<template>
  <section class="label-control panel" :aria-label="localized(component.label)">
    <p>{{ text }}</p>
  </section>
</template>

<style scoped>
.label-control {
  font-size: 1.125rem;
  text-align: center;
}
</style>
