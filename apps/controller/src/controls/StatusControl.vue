<script setup lang="ts">
import { privateValueSchemas, type Component } from '@capslock/protocol';
import { computed } from 'vue';
import { localized } from '../i18n/fr';

const props = defineProps<{ component: Extract<Component, { kind: 'status' }>; value?: unknown }>();

const text = computed(() => privateValueSchemas.status.safeParse(props.value).data ?? '');
</script>

<template>
  <!-- role="status" : le lecteur d'écran annonce chaque nouveau texte sans couper le joueur. -->
  <div role="status" class="status-control panel" :aria-label="localized(component.label)">
    {{ text }}
  </div>
</template>

<style scoped>
.status-control {
  min-height: var(--touch-target-min);
  font-weight: 700;
  text-align: center;
}
</style>
