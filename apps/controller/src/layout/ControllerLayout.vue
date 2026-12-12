<script setup lang="ts">
import type {
  ClientPayload,
  Component,
  Layout,
  Orientation,
  PublicPlayer,
} from '@capslock/protocol';
import { playerColor } from '@capslock/ui';
import { computed, provide } from 'vue';
import AvatarControl from '../controls/AvatarControl.vue';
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
import { GESTURE_BUTTONS } from './gesture-buttons';
import { gridArea, placeComponents } from './placement';
import { PLAYERS } from './players';

type InputKind = ClientPayload<'controller:input'>['k'];

const props = withDefaults(
  defineProps<{
    layout: Layout;
    privateValues: Record<string, unknown>;
    // Orientation du téléphone ; le jeu peut en imposer une autre.
    screen?: Orientation;
    players?: PublicPlayer[];
    playerId?: string | null;
    // Option d'accessibilité du joueur, lue par les zones tactiles.
    gestureButtons?: boolean;
  }>(),
  { screen: 'portrait', players: () => [], playerId: null, gestureButtons: false },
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
  avatar: AvatarControl,
};

provide(
  GESTURE_BUTTONS,
  computed(() => props.gestureButtons),
);
provide(
  PLAYERS,
  computed(() => ({ players: props.players, playerId: props.playerId })),
);

const ownColor = computed(
  () => props.players.find((player) => player.playerId === props.playerId)?.color ?? 0,
);

function cellStyle(component: Component, rect: Parameters<typeof gridArea>[0]) {
  return { gridArea: gridArea(rect), '--accent': playerColor(component.accent!) };
}

// Le serveur refuse aussi ces entrées : la manette ne les envoie pas.
function onInput(component: Component, kind: InputKind, data?: unknown): void {
  if (component.state !== 'disabled') emit('input', component.id, kind, data);
}

// Chaque composant reçoit sa couleur d'accent : celle du jeu, sinon celle du joueur.
const placement = computed(() => {
  const placed = placeComponents(props.layout, props.screen);
  const items = placed.items.map(({ component, rect }) => ({
    component: { ...component, accent: component.accent ?? ownColor.value },
    rect,
  }));
  return { ...placed, items };
});
const gridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${placement.value.grid.columns}, minmax(0, 1fr))`,
  // Les lignes se partagent l'écran sans le dépasser, en gardant la taille d'une cible tactile.
  gridTemplateRows: `repeat(${placement.value.grid.rows}, minmax(var(--touch-target-min, 44px), 1fr))`,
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
      :class="component.state ? `state-${component.state}` : undefined"
      :style="cellStyle(component, rect)"
    >
      <p v-if="component.state === 'disabled'" class="visually-hidden">{{ t.layout.disabled }}</p>
      <p v-else-if="component.state === 'highlighted'" class="visually-hidden">
        {{ t.layout.highlighted }}
      </p>
      <component
        :is="CONTROLS[component.kind]"
        v-if="CONTROLS[component.kind]"
        :component="component"
        :value="privateValues[component.id]"
        :data-component="component.id"
        :aria-disabled="component.state === 'disabled' || undefined"
        @input="(kind: InputKind, data?: unknown) => onInput(component, kind, data)"
      />
      <p v-else class="panel muted" :data-component="component.id">
        {{ t.controls.unavailable(component.kind) }}
      </p>
    </div>
  </main>
</template>

<style scoped>
/* Grille du jeu. Elle tient dans l'écran, même avec le texte agrandi : la page ne défile pas en jeu. */
.controller-layout {
  display: grid;
  gap: 0.75rem;
  /* Hauteur fixée : les lignes se partagent l'écran au lieu de prendre la hauteur de la plus grande. */
  height: 100%;
  flex: 1 1 0;
  min-height: 0;
  padding: 1rem max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom))
    max(1rem, env(safe-area-inset-left));
  overscroll-behavior: none;
  /* Aucun geste du navigateur (défilement, zoom accidentel) entre les contrôles. */
  touch-action: none;
}
/* 44 px au moins : taille minimale d'une cible tactile. */
.cell {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.75rem;
  min-width: 44px;
  min-height: 44px;
  border-radius: var(--radius);
}
/* Grisé : estompé, rayé et sans toucher. L'état ne repose jamais sur la couleur seule. */
.state-disabled {
  opacity: 0.45;
  filter: grayscale(1);
  pointer-events: none;
  outline: 3px dashed var(--outline);
  outline-offset: 2px;
}
/* Mis en avant : double contour épais et halo dans la couleur d'accent. */
.state-highlighted {
  outline: 6px double var(--color-bone);
  outline-offset: 4px;
  filter: drop-shadow(0 0 12px var(--accent));
}
</style>
