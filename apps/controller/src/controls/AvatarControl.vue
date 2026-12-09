<script setup lang="ts">
import type { Component } from '@capslock/protocol';
import { computed, inject } from 'vue';
import PlayerAvatar from '../components/PlayerAvatar.vue';
import { localized, t } from '../i18n/fr';
import { PLAYERS } from '../layout/players';

const props = defineProps<{ component: Extract<Component, { kind: 'avatar' }> }>();

const context = inject(PLAYERS, null);
// Sans id, le composant montre le joueur de cette manette.
const player = computed(() => {
  const id = props.component.player ?? context?.value.playerId;
  return context?.value.players.find((candidate) => candidate.playerId === id) ?? null;
});
</script>

<template>
  <figure class="avatar-control" :aria-label="localized(component.label)">
    <template v-if="player">
      <PlayerAvatar class="picture" :color="player.color" :shape="player.shape" />
      <figcaption>{{ player.nickname }}</figcaption>
    </template>
    <figcaption v-else class="muted">{{ t.controls.avatar.absent }}</figcaption>
  </figure>
</template>

<style scoped>
.avatar-control {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  margin: 0;
}
.picture {
  width: 4rem;
  height: 4rem;
}
figcaption {
  font-weight: 700;
  overflow-wrap: anywhere;
}
</style>
