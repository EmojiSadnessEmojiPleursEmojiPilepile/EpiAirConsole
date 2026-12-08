<script setup lang="ts">
import { useId } from 'vue';
import { t } from '../i18n/fr';

defineProps<{ enabled: boolean }>();
const emit = defineEmits<{ change: [enabled: boolean] }>();
const id = useId();
</script>

<template>
  <div class="dev-mode">
    <label :for="id" class="option">
      <input
        :id="id"
        type="checkbox"
        :checked="enabled"
        :aria-describedby="`${id}-hint`"
        @change="emit('change', ($event.target as HTMLInputElement).checked)"
      />
      {{ t.host.devMode }}
    </label>
    <p :id="`${id}-hint`" class="muted">{{ t.host.devModeHint }}</p>
  </div>
</template>

<style scoped>
.dev-mode p {
  margin: 0.25rem 0 0;
  font-size: 0.875rem;
}
.option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: var(--touch-target-min);
  padding: 0 0.75rem;
  border: 2px solid var(--text-muted);
  border-radius: var(--radius);
  background: var(--surface-panel);
}
.option:has(input:checked) {
  border-color: var(--focus);
}
input {
  width: 1.5rem;
  height: 1.5rem;
  margin: 0;
  accent-color: var(--focus);
}
</style>
