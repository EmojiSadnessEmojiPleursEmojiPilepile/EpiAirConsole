<script setup lang="ts">
import { ref, watch } from 'vue';
import StateIllustration from '../components/StateIllustration.vue';
import { t } from '../i18n/fr';

const props = withDefaults(
  defineProps<{
    code: string;
    defaultNickname?: string;
    error: string;
    notice: string;
    busy: boolean;
  }>(),
  { defaultNickname: '' },
);
const emit = defineEmits<{ submit: [code: string, nickname: string] }>();

const code = ref(props.code.replace(/^(\d{4})(\d{4})$/, '$1 $2'));
const nickname = ref(props.defaultNickname);

// Préremplit le pseudo avec celui du compte si le joueur n'a pas encore saisi le sien.
watch(
  () => props.defaultNickname,
  (next, previous) => {
    if (nickname.value === '' || nickname.value === previous) nickname.value = next;
  },
);

function submit(): void {
  emit('submit', code.value, nickname.value);
}
</script>

<template>
  <main class="page">
    <h1>{{ t.join.title }}</h1>
    <template v-if="notice">
      <StateIllustration state="closed" />
      <p role="status" class="panel">{{ notice }}</p>
    </template>

    <form class="join-form" novalidate @submit.prevent="submit">
      <div class="field">
        <label for="room-code">
          {{ t.join.codeLabel }}
          <input
            id="room-code"
            v-model="code"
            class="input"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="9"
            aria-describedby="room-code-hint"
            required
          />
        </label>
        <p id="room-code-hint" class="muted">{{ t.join.codeHint }}</p>
      </div>

      <div class="field">
        <label for="nickname">
          {{ t.join.nicknameLabel }}
          <input
            id="nickname"
            v-model="nickname"
            class="input"
            type="text"
            autocomplete="nickname"
            maxlength="16"
            aria-describedby="nickname-hint"
            required
          />
        </label>
        <p id="nickname-hint" class="muted">{{ t.join.nicknameHint }}</p>
      </div>

      <p v-if="error" role="alert" class="alert">{{ error }}</p>
      <button class="button" type="submit" :disabled="busy">
        {{ busy ? t.join.submitting : t.join.submit }}
      </button>
    </form>
  </main>
</template>

<style scoped>
.join-form {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}
label {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  font-weight: 700;
}
.input {
  min-height: var(--touch-target-min);
  padding: 0.625rem 0.75rem;
  border: 2px solid var(--text-muted);
  border-radius: var(--radius);
  background: var(--surface-panel);
  color: var(--text-main);
  font: inherit;
  font-size: 1.125rem;
  font-weight: 400;
}
#room-code {
  letter-spacing: 0.2em;
}
</style>
