<script setup lang="ts">
import type { AccessibilityOptions } from '@capslock/protocol';
import { nextTick, onMounted, onUnmounted, ref, useId, useTemplateRef } from 'vue';
import { t } from '../i18n/fr';
import {
  deleteAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
  type PublicAccount,
} from './auth-client';

const props = defineProps<{
  available: boolean;
  account: PublicAccount | null;
  accessibility: AccessibilityOptions;
}>();

const emit = defineEmits<{
  'update:account': [account: PublicAccount | null];
  close: [];
}>();

const id = useId();
const title = useTemplateRef<HTMLHeadingElement>('title');
const confirmDeleteButton = useTemplateRef<HTMLButtonElement>('confirmDeleteButton');

type Mode = 'login' | 'register';
const mode = ref<Mode>('login');
const username = ref('');
const password = ref('');
const email = ref('');
const busy = ref(false);
const error = ref('');
const notice = ref('');
const confirmingDelete = ref(false);

function switchMode(next: Mode): void {
  mode.value = next;
  error.value = '';
  notice.value = '';
  password.value = '';
}

async function onSubmit(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  notice.value = '';

  const result =
    mode.value === 'register'
      ? await registerAccount({
          username: username.value,
          password: password.value,
          email: email.value.trim() || undefined,
          accessibility: props.accessibility,
        })
      : await loginAccount({
          username: username.value,
          password: password.value,
        });

  busy.value = false;
  if (!result.ok) {
    error.value = result.error;
    return;
  }

  password.value = '';
  notice.value = mode.value === 'register' ? t.account.created : t.account.loggedIn;
  emit('update:account', result.data);
}

async function onLogout(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  notice.value = '';
  confirmingDelete.value = false;

  const result = await logoutAccount();
  busy.value = false;
  if (!result.ok) {
    error.value = result.error;
    return;
  }

  notice.value = t.account.loggedOut;
  emit('update:account', null);
}

async function askDelete(): Promise<void> {
  confirmingDelete.value = true;
  error.value = '';
  await nextTick();
  confirmDeleteButton.value?.focus();
}

async function confirmDelete(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  notice.value = '';

  const result = await deleteAccount();
  busy.value = false;
  if (!result.ok) {
    error.value = result.error;
    return;
  }

  confirmingDelete.value = false;
  username.value = '';
  password.value = '';
  email.value = '';
  notice.value = t.account.deleted;
  emit('update:account', null);
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close');
}

onMounted(() => {
  title.value?.focus();
  document.addEventListener('keydown', onKeyDown);
});
onUnmounted(() => document.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <section class="page account-menu" :aria-labelledby="`${id}-title`">
    <h1 :id="`${id}-title`" ref="title" tabindex="-1">{{ t.account.title }}</h1>

    <p v-if="notice" role="status" class="panel">{{ notice }}</p>
    <p v-if="error" role="alert" class="alert">{{ error }}</p>

    <p v-if="!available" class="panel">{{ t.account.unavailable }}</p>

    <template v-else-if="account">
      <div class="panel profile">
        <p class="profile-name">{{ t.account.connectedAs(account.username) }}</p>
        <p class="muted">
          {{ account.email ? t.account.emailValue(account.email) : t.account.noEmail }}
        </p>
      </div>

      <button class="button secondary" type="button" :disabled="busy" @click="onLogout">
        {{ t.account.logout }}
      </button>

      <div v-if="confirmingDelete" class="panel confirm-box">
        <p>{{ t.account.confirmDelete }}</p>
        <div class="actions">
          <button
            ref="confirmDeleteButton"
            class="button"
            type="button"
            :disabled="busy"
            @click="confirmDelete"
          >
            {{ t.account.confirm }}
          </button>
          <button
            class="button secondary"
            type="button"
            :disabled="busy"
            @click="confirmingDelete = false"
          >
            {{ t.account.cancel }}
          </button>
        </div>
      </div>
      <button v-else class="button secondary" type="button" :disabled="busy" @click="askDelete">
        {{ t.account.delete }}
      </button>
    </template>

    <template v-else>
      <p class="muted">{{ t.account.guestHint }}</p>

      <div class="mode-switch" role="group" :aria-label="t.account.title">
        <button
          type="button"
          class="mode-tab"
          :aria-pressed="mode === 'login'"
          @click="switchMode('login')"
        >
          {{ t.account.tabs.login }}
        </button>
        <button
          type="button"
          class="mode-tab"
          :aria-pressed="mode === 'register'"
          @click="switchMode('register')"
        >
          {{ t.account.tabs.register }}
        </button>
      </div>

      <form class="account-form" novalidate @submit.prevent="onSubmit">
        <div class="field">
          <label :for="`${id}-username`">
            {{ t.account.usernameLabel }}
            <input
              :id="`${id}-username`"
              v-model="username"
              class="input"
              type="text"
              autocomplete="username"
              maxlength="16"
              :aria-describedby="`${id}-username-hint`"
              required
            />
          </label>
          <p :id="`${id}-username-hint`" class="muted">{{ t.account.usernameHint }}</p>
        </div>

        <div class="field">
          <label :for="`${id}-password`">
            {{ t.account.passwordLabel }}
            <input
              :id="`${id}-password`"
              v-model="password"
              class="input"
              type="password"
              :autocomplete="mode === 'register' ? 'new-password' : 'current-password'"
              maxlength="128"
              :aria-describedby="mode === 'register' ? `${id}-password-hint` : undefined"
              required
            />
          </label>
          <p v-if="mode === 'register'" :id="`${id}-password-hint`" class="muted">
            {{ t.account.passwordHint }}
          </p>
        </div>

        <div v-if="mode === 'register'" class="field">
          <label :for="`${id}-email`">
            {{ t.account.emailLabel }}
            <input
              :id="`${id}-email`"
              v-model="email"
              class="input"
              type="email"
              autocomplete="email"
              maxlength="254"
            />
          </label>
        </div>

        <button class="button" type="submit" :disabled="busy">
          {{
            busy
              ? t.account.submitting
              : mode === 'register'
                ? t.account.registerSubmit
                : t.account.loginSubmit
          }}
        </button>
      </form>
    </template>

    <button class="button secondary" type="button" @click="emit('close')">
      {{ t.account.close }}
    </button>
  </section>
</template>

<style scoped>
h1:focus {
  outline: none;
}
.mode-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}
.mode-tab {
  min-height: var(--touch-target-min);
  padding: 0.5rem 0.75rem;
  border: 2px solid var(--text-muted);
  border-radius: var(--radius);
  background: var(--surface-panel);
  color: var(--text-main);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.mode-tab[aria-pressed='true'] {
  border-color: var(--focus);
  background: var(--action-main);
}
.account-form,
.profile,
.confirm-box {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.profile-name {
  font-weight: 700;
  font-size: 1.125rem;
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
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.secondary {
  background: var(--surface-panel);
}
</style>
