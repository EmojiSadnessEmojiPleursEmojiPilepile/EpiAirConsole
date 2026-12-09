<script setup lang="ts">
import { avatarId, srcset } from '../skin';

// Décoratif : le pseudo est toujours affiché à côté. La forme distingue les joueurs sans la couleur.
withDefaults(defineProps<{ color: number; shape?: number }>(), { shape: 0 });
</script>

<template>
  <img class="player-avatar" alt="" :srcset="srcset(avatarId(shape, color))" />
</template>

<style scoped>
.player-avatar {
  flex: none;
  width: 2.75rem;
  height: 2.75rem;
}
</style>
