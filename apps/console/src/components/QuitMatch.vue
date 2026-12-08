<script setup lang="ts">
import type { Ack, ClientMessageType, ServerPayload } from '@capslock/protocol';
import { nextTick, ref, useTemplateRef, watch } from 'vue';

const props = defineProps<{
  state: ServerPayload<'room:state'>['state'];
  send: (type: ClientMessageType, payload: unknown) => Promise<Ack<unknown>>;
}>();

const confirming = ref(false);
const error = ref('');
const confirmButton = useTemplateRef<HTMLButtonElement>('confirmButton');

watch(
  () => props.state,
  () => {
    confirming.value = false;
    error.value = '';
  },
);

async function ask(): Promise<void> {
  confirming.value = true;
  await nextTick();
  confirmButton.value?.focus();
}

async function quit(): Promise<void> {
  confirming.value = false;
  const ack = await props.send('game:quit', {});
  error.value = ack.ok ? '' : ack.error.message;
}
</script>

<template>
  <div v-if="state !== 'lobby'" class="quit-match" :class="{ playing: state === 'in-game' }">
    <p v-if="state === 'results'">Partie terminée.</p>
    <template v-if="confirming">
      <p>La partie s'arrête pour tout le monde.</p>
      <button ref="confirmButton" class="danger" type="button" @click="quit">Confirmer</button>
      <button type="button" @click="confirming = false">Annuler</button>
    </template>
    <button v-else-if="state === 'in-game'" class="danger" type="button" @click="ask">
      Quitter la partie
    </button>
    <button v-else type="button" @click="quit">Retour au lobby</button>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.quit-match {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
}
.quit-match p {
  flex-basis: 100%;
  margin: 0;
}
/* Pendant la partie : au-dessus de l'iframe du jeu, en bas à gauche. */
.quit-match.playing {
  position: fixed;
  bottom: 16px;
  left: 16px;
  z-index: 3;
  max-width: 320px;
  margin: 0;
  padding: 8px;
  border-radius: 8px;
  background: rgb(0 0 0 / 75%);
  color: #fff;
}
button {
  min-height: 44px;
  padding: 0 16px;
  border: 2px solid #fff;
  border-radius: 8px;
  background: #23294a;
  color: #fff;
  font: inherit;
  cursor: pointer;
}
button.danger {
  background: #8b1a1a;
}
.error {
  color: #ff8a8a;
}
</style>
