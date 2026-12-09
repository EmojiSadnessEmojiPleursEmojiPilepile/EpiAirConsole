<script setup lang="ts">
import { playerColor } from '@capslock/ui';
import { computed } from 'vue';

// Décoratif : le pseudo est toujours affiché à côté.
const props = withDefaults(defineProps<{ color: number; shape?: number }>(), { shape: 0 });

// Une forme par index `shape` (0 à 9) : carré, rond, triangle, &, croix, cœur, étoile, ?, pentagone, @.
const POLYGONS: Record<number, string> = {
  2: '20,4 37,35 3,35',
  4: '14,3 26,3 26,14 37,14 37,26 26,26 26,37 14,37 14,26 3,26 3,14 14,14',
  6: '20,3 24.7,15 37,15.5 27.4,23.4 30.6,36 20,29 9.4,36 12.6,23.4 3,15.5 15.3,15',
  8: '20,3 37,15.5 30.5,36 9.5,36 3,15.5',
};
const GLYPHS: Record<number, string> = { 3: '&', 7: '?', 9: '@' };
const HEART = 'M20 36 C6 26 2 18 4 11 C6 4 15 3 20 10 C25 3 34 4 36 11 C38 18 34 26 20 36 Z';

const fill = computed(() => playerColor(props.color));
</script>

<template>
  <svg class="player-avatar" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <g :fill="fill" stroke="var(--color-bone)" stroke-width="3" stroke-linejoin="round">
      <circle v-if="shape === 1" cx="20" cy="20" r="17" />
      <path v-else-if="shape === 5" :d="HEART" />
      <polygon v-else-if="POLYGONS[shape]" :points="POLYGONS[shape]" />
      <text
        v-else-if="GLYPHS[shape]"
        x="20"
        y="33"
        text-anchor="middle"
        font-size="34"
        font-weight="900"
        paint-order="stroke"
      >
        {{ GLYPHS[shape] }}
      </text>
      <rect v-else x="3" y="3" width="34" height="34" />
    </g>
  </svg>
</template>

<style scoped>
.player-avatar {
  flex: none;
  width: 2.5rem;
  height: 2.5rem;
}
</style>
