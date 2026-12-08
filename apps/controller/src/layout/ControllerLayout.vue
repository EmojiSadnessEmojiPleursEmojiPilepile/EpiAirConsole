<script setup lang="ts">
import type { ClientPayload, Component, Layout } from '@capslock/protocol';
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
import { placeComponents } from './placement';

type InputKind = ClientPayload<'controller:input'>['k'];

const props = defineProps<{ layout: Layout; privateValues: Record<string, unknown> }>();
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

const ROWS = [1, 2, 3] as const;
const COLUMN_NAMES: Record<number, string> = { 1: 'left', 2: 'center', 3: 'right' };

const rows = computed(() => {
  const cells = placeComponents(props.layout);
  return ROWS.map((row) => ({ row, cells: cells.filter((cell) => cell.row === row) })).filter(
    (row) => row.cells.length > 0,
  );
});

function columnName(column: number | null): string {
  return column === null ? 'all' : COLUMN_NAMES[column]!;
}
</script>

<template>
  <main class="controller-layout" :class="`orientation-${layout.orientation}`">
    <h1 class="visually-hidden">{{ t.layout.title }}</h1>
    <div v-for="{ row, cells } in rows" :key="row" class="row" :class="`row-${row}`">
      <div
        v-for="cell in cells"
        :key="cell.key"
        class="cell"
        :class="`column-${columnName(cell.column)}`"
        :data-cell="cell.key"
      >
        <template v-for="component in cell.components" :key="component.id">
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
        </template>
      </div>
    </div>
  </main>
</template>

<style scoped>
.controller-layout {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-height: 100%;
  padding: 1rem max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom))
    max(1rem, env(safe-area-inset-left));
  overscroll-behavior: none;
  touch-action: manipulation;
}
/* Trois rangées : haut, milieu (le reste de la hauteur), bas. */
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.row-2 {
  flex: 1;
}
.cell {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}
/* Les côtés gardent la taille de leurs composants ; un centre trop étroit passe à la ligne. */
.column-left,
.column-right {
  flex: 0 0 auto;
}
.column-center {
  flex: 1 1 12rem;
}
.column-all {
  flex: 1 1 100%;
}
.column-right {
  margin-left: auto;
}
.orientation-landscape .column-center {
  flex-basis: 8rem;
}
</style>
