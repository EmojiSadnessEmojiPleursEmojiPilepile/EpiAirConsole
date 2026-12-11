<script setup lang="ts">
import type { AccessibilityOptions } from '@capslock/protocol';
import { onMounted, onUnmounted, useId, useTemplateRef } from 'vue';
import DevModeSwitch from '../host/DevModeSwitch.vue';
import { t } from '../i18n/fr';

// devMode : null quand le joueur n'est pas l'hôte (pas de bouton du mode développeur).
const props = withDefaults(
  defineProps<{ options: AccessibilityOptions; devMode?: boolean | null }>(),
  { devMode: null },
);
const emit = defineEmits<{
  change: [options: AccessibilityOptions];
  'dev-mode': [enabled: boolean];
  close: [];
}>();

const COLORBLIND_MODES = ['none', 'protanopia', 'deuteranopia', 'tritanopia'] as const;
const TEXT_SIZES = ['normal', 'large', 'x-large'] as const;
const SWITCHES = [
  'slowMode',
  'soundCaptions',
  'noFlashing',
  'noVibration',
  'gestureButtons',
] as const;

const id = useId();
const title = useTemplateRef<HTMLHeadingElement>('title');

function update<K extends keyof AccessibilityOptions>(key: K, value: AccessibilityOptions[K]) {
  emit('change', { ...props.options, [key]: value });
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close');
}

// Le lecteur d'écran commence la lecture au titre du menu.
onMounted(() => {
  title.value?.focus();
  document.addEventListener('keydown', onKeyDown);
});
onUnmounted(() => document.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <section class="page accessibility-menu" :aria-labelledby="`${id}-title`">
    <h1 :id="`${id}-title`" ref="title" tabindex="-1">{{ t.accessibility.title }}</h1>

    <fieldset>
      <legend>{{ t.accessibility.colorblindMode }}</legend>
      <label v-for="mode in COLORBLIND_MODES" :key="mode" :for="`${id}-${mode}`" class="option">
        <input
          :id="`${id}-${mode}`"
          type="radio"
          :name="`${id}-colorblind`"
          :checked="options.colorblindMode === mode"
          @change="update('colorblindMode', mode)"
        />
        {{ t.accessibility.colorblindModes[mode] }}
      </label>
    </fieldset>

    <fieldset>
      <legend>{{ t.accessibility.textSize }}</legend>
      <label v-for="size in TEXT_SIZES" :key="size" :for="`${id}-${size}`" class="option">
        <input
          :id="`${id}-${size}`"
          type="radio"
          :name="`${id}-text-size`"
          :checked="options.textSize === size"
          @change="update('textSize', size)"
        />
        {{ t.accessibility.textSizes[size] }}
      </label>
    </fieldset>

    <div class="switches">
      <label v-for="key in SWITCHES" :key="key" :for="`${id}-${key}`" class="option">
        <input
          :id="`${id}-${key}`"
          type="checkbox"
          :checked="options[key]"
          @change="update(key, ($event.target as HTMLInputElement).checked)"
        />
        {{ t.accessibility[key] }}
      </label>
    </div>

    <DevModeSwitch v-if="devMode !== null" :enabled="devMode" @change="emit('dev-mode', $event)" />

    <button class="button" type="button" @click="emit('close')">
      {{ t.accessibility.close }}
    </button>
  </section>
</template>

<style scoped>
h1:focus {
  outline: none;
}
fieldset,
.switches {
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
