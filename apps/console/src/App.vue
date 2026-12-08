<script setup lang="ts">
import HostView from './views/HostView.vue';
import PlayerView from './views/PlayerView.vue';

// "/" → écran de lobby (hôte) · "/?mode=join" → page des joueurs
const isJoin = new URLSearchParams(window.location.search).get('mode') === 'join';
</script>

<template>
  <PlayerView v-if="isJoin" />
  <HostView v-else />
</template>
