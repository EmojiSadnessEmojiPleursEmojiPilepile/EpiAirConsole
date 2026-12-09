<script setup lang="ts">
import type { ClientPayload, Component, Layout, Orientation } from '@capslock/protocol';
import { computed } from 'vue';
import ButtonControl from '../controls/ButtonControl.vue';
import CardsControl from '../controls/CardsControl.vue';
import ChoiceControl from '../controls/ChoiceControl.vue';
import DpadControl from '../controls/DpadControl.vue';
import DrawingControl from '../controls/DrawingControl.vue';
import JoystickControl from '../controls/JoystickControl.vue';
import LabelControl from '../controls/LabelControl.vue';
import StatusControl from '../controls/StatusControl.vue';
import TextControl from '../controls/TextControl.vue';
import TiltControl from '../controls/TiltControl.vue';
import TouchpadControl from '../controls/TouchpadControl.vue';
import { t } from '../i18n/fr';
import { gridArea, placeComponents } from './placement';

type InputKind = ClientPayload<'controller:input'>['k'];

const props = withDefaults(
  defineProps<{
    layout: Layout;
    privateValues: Record<string, unknown>;
    // Orientation du téléphone ; le jeu peut en imposer une autre.
    screen?: Orientation;
  }>(),
  { screen: 'portrait' },
);
const emit = defineEmits<{ input: [component: string, kind: InputKind, data?: unknown] }>();

const CONTROLS: Partial<Record<Component['kind'], object>> = {
  button: ButtonControl,
  dpad: DpadControl,
  joystick: JoystickControl,
  touchpad: TouchpadControl,
  drawing: DrawingControl,
  tilt: TiltControl,
  choice: ChoiceControl,
  text: TextControl,
  label: LabelControl,
  status: StatusControl,
  cards: CardsControl,
};

const placement = computed(() => placeComponents(props.layout, props.screen));
const gridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${placement.value.grid.columns}, minmax(0, 1fr))`,
  gridTemplateRows: `repeat(${placement.value.grid.rows}, minmax(min-content, 1fr))`,
}));
</script>

<template>
  <main
    class="controller-layout"
    :class="`orientation-${placement.orientation}`"
    :style="gridStyle"
  >
    <h1 class="visually-hidden">{{ t.layout.title }}</h1>
    <!-- L'ordre du DOM suit la lecture de la grille : le focus au clavier aussi. -->
    <div
      v-for="{ component, rect } in placement.items"
      :key="component.id"
      class="cell"
      :style="{ gridArea: gridArea(rect) }"
    >
      <component
        :is="CONTROLS[component.kind]"
        v-if="CONTROLS[component.kind]"
        :component="component"
        :value="privateValues[component.id]"
        :data-component="component.id"
        @input="(kind: InputKind, data?: unknown) => emit('input', component.id, kind, data)"
      />
      <p v-else class="panel muted" :data-component="component.id">
        {{ t.controls.unavailable(component.kind) }}
      </p>
    </div>
  </main>
</template>

<style scoped>
/* Grille du jeu. Une ligne garde au moins la hauteur de son contenu (texte agrandi) ; la page défile alors. */
.controller-layout {
  display: grid;
  gap: 0.75rem;
  /* Hauteur fixée : les lignes se partagent l'écran au lieu de prendre la hauteur de la plus grande. */
  height: 100%;
  padding: 1rem max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom))
    max(1rem, env(safe-area-inset-left));
  overscroll-behavior: none;
  touch-action: manipulation;
}
/* 44 px au moins : taille minimale d'une cible tactile. */
.cell {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.75rem;
  min-width: 44px;
  min-height: 44px;
}
</style>
