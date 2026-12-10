<script setup lang="ts">
import type { ServerPayload } from '@capslock/protocol';
import { ref, useId } from 'vue';

defineProps<{
  state: ServerPayload<'room:state'>['state'];
  devMode: boolean;
  message: { text: string; failed: boolean } | null;
}>();
const emit = defineEmits<{ import: [url: string]; loadLocal: [url: string] }>();

const id = useId();
const repoUrl = ref('');
const localUrl = ref('http://localhost:5175/');
</script>

<template>
  <section v-if="state !== 'in-game'" class="external-games" :aria-labelledby="`${id}-title`">
    <h2 :id="`${id}-title`">Jeux extérieurs</h2>
    <form @submit.prevent="emit('import', repoUrl.trim())">
      <label :for="`${id}-repo`">
        Lien du dépôt GitHub
        <input
          :id="`${id}-repo`"
          v-model="repoUrl"
          type="url"
          placeholder="https://github.com/organisation/depot"
          required
        />
      </label>
      <button type="submit">Importer le jeu</button>
    </form>
    <form v-if="devMode" @submit.prevent="emit('loadLocal', localUrl.trim())">
      <label :for="`${id}-local`">
        Adresse du jeu local
        <input :id="`${id}-local`" v-model="localUrl" type="url" required />
      </label>
      <button type="submit">Charger le jeu local</button>
    </form>
    <p
      v-if="message"
      :role="message.failed ? 'alert' : 'status'"
      :class="{ error: message.failed }"
    >
      {{ message.text }}
    </p>
  </section>
</template>

<style scoped>
.external-games {
  width: 100%;
}
h2 {
  font-size: 18px;
  margin: 24px 0 8px;
}
form,
label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
}
input {
  min-height: 44px;
  padding: 0 8px;
  box-sizing: border-box;
}
button {
  min-height: 44px;
}
.error {
  color: #ff8080;
}
</style>
