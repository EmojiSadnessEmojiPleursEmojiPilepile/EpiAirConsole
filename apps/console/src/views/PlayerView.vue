<script setup lang="ts">
import { ref } from 'vue';
import MessageList from '../components/MessageList.vue';
import { useControllerRoom } from '../composables/useControllerRoom';
import { useLobby } from '../composables/useLobby';

const { messages, connected, joined, error, join, sendMessage } = useLobby('player');
const { error: roomError, join: joinRoom } = useControllerRoom();
const roomCode = new URLSearchParams(window.location.search).get('code');

const name = ref('');
const text = ref('');

async function onJoin(): Promise<void> {
  const n = name.value.trim();
  if (!n) return;
  if (roomCode && !(await joinRoom(roomCode, n))) return;
  join(n);
}

function onSend(): void {
  const t = text.value.trim();
  if (!t) return;
  sendMessage(t);
  text.value = '';
}
</script>

<template>
  <main v-if="!joined" class="center">
    <h1>Rejoindre le lobby</h1>
    <input
      v-model="name"
      class="input"
      placeholder="Ton pseudo"
      maxlength="16"
      @keyup.enter="onJoin"
    />
    <button class="button" :disabled="!connected" @click="onJoin">Entrer</button>
    <p v-if="!connected" class="error">Serveur injoignable…</p>
    <p v-else-if="roomError" class="error">{{ roomError }}</p>
    <p v-else-if="error" class="error">{{ error }}</p>
  </main>

  <main v-else class="chat">
    <h2>
      Connecté en tant que {{ name }} <span v-if="!connected" class="error">(hors ligne)</span>
    </h2>
    <MessageList :messages="messages" />
    <p v-if="error" class="error">{{ error }}</p>
    <div class="send">
      <input
        v-model="text"
        class="input"
        placeholder="Écris un texte…"
        maxlength="280"
        @keyup.enter="onSend"
      />
      <button class="button" @click="onSend">Envoyer</button>
    </div>
  </main>
</template>

<style scoped>
.center {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
}
.chat {
  height: 100vh;
  display: flex;
  flex-direction: column;
  padding: 16px;
  box-sizing: border-box;
}
h1 {
  font-size: 28px;
  margin: 0 0 16px;
}
h2 {
  font-size: 18px;
  margin: 0 0 8px;
}
.center .input {
  width: 100%;
  max-width: 400px;
  margin-bottom: 12px;
}
.send {
  display: flex;
  gap: 8px;
  padding-top: 8px;
}
.send .input {
  flex: 1;
}
</style>
