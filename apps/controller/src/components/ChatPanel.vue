<script setup lang="ts">
import { CHAT_MESSAGE_MAX_LENGTH } from '@capslock/protocol';
import { nextTick, ref, useId, useTemplateRef, watch } from 'vue';
import { t } from '../i18n/fr';
import type { ChatEntry } from '../session/controller-session';
import PlayerAvatar from './PlayerAvatar.vue';

const props = defineProps<{
  entries: ChatEntry[];
  // Renvoie null si le serveur accepte, sinon le message d'erreur.
  send: (text: string) => Promise<string | null>;
}>();

const id = useId();
const text = ref('');
const busy = ref(false);
const error = ref('');
const list = useTemplateRef<HTMLElement>('list');

async function submit(): Promise<void> {
  const value = text.value.trim();
  if (value === '' || busy.value) return;
  busy.value = true;
  const refused = await props.send(value);
  busy.value = false;
  error.value = refused ?? '';
  if (refused === null) text.value = '';
}

watch(
  () => props.entries.length,
  async () => {
    await nextTick();
    list.value?.scrollTo({ top: list.value.scrollHeight });
  },
);
</script>

<template>
  <section class="chat" :aria-labelledby="`${id}-title`">
    <h2 :id="`${id}-title`">{{ t.chat.title }}</h2>
    <p v-if="entries.length === 0" class="muted">{{ t.chat.empty }}</p>
    <ul v-else ref="list" class="messages" role="log">
      <li v-for="entry in entries" :key="entry.messageId" class="message">
        <PlayerAvatar :color="entry.color" :shape="entry.shape" />
        <p>
          <span class="author">{{ entry.nickname }}</span>
          <span class="text">{{ entry.text }}</span>
        </p>
      </li>
    </ul>

    <form class="chat-form" novalidate @submit.prevent="submit">
      <label :for="`${id}-text`" class="field">
        <span class="visually-hidden">{{ t.chat.label }}</span>
        <input
          :id="`${id}-text`"
          v-model="text"
          class="input"
          type="text"
          autocomplete="off"
          enterkeyhint="send"
          :maxlength="CHAT_MESSAGE_MAX_LENGTH"
          :placeholder="t.chat.label"
        />
      </label>
      <button class="button" type="submit" :disabled="busy || text.trim() === ''">
        {{ t.chat.send }}
      </button>
    </form>
    <p v-if="error" role="alert" class="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
h2 {
  margin-bottom: 0.5rem;
  font-size: 1.125rem;
}
.messages {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  max-height: 14rem;
  margin: 0 0 0.75rem;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}
.message {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}
.message p {
  margin: 0;
  overflow-wrap: anywhere;
}
.author {
  display: block;
  font-weight: 700;
}
.chat-form {
  display: flex;
  gap: 0.5rem;
}
.field {
  display: flex;
  flex: 1;
  min-width: 0;
}
.input {
  flex: 1;
  min-width: 0;
  min-height: var(--touch-target-min);
  padding: 0.625rem 0.75rem;
  border: 2px solid var(--text-muted);
  border-radius: var(--radius);
  background: var(--surface-panel);
  color: var(--text-main);
  font: inherit;
}
</style>
