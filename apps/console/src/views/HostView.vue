<script setup lang="ts">
import { computed } from 'vue';
import QrcodeVue from 'qrcode.vue';
import MessageList from '../components/MessageList.vue';
import { useLobby } from '../composables/useLobby';

const { players, messages, connected } = useLobby('host');

const configuredHost = import.meta.env.VITE_HOST_IP;
const configuredServerHost = import.meta.env.VITE_SERVER_URL
  ? new URL(import.meta.env.VITE_SERVER_URL).hostname
  : undefined;
const isLocalHost = (host: string): boolean => ['localhost', '127.0.0.1', '[::1]'].includes(host);

const joinUrl = computed(() => {
  const { protocol, hostname, port } = window.location;
  const host =
    configuredHost ??
    (!isLocalHost(hostname)
      ? hostname
      : configuredServerHost && !isLocalHost(configuredServerHost)
        ? configuredServerHost
        : hostname);
  return `${protocol}//${host}${port ? ':' + port : ''}/?mode=join`;
});
</script>

<template>
  <main class="host">
    <section class="left">
      <h1>Lobby</h1>
      <div class="qr"><QrcodeVue :value="joinUrl" :size="240" level="M" /></div>
      <p class="muted">Scanne pour rejoindre</p>
      <p class="url">{{ joinUrl }}</p>

      <h2>
        Joueurs ({{ players.length }})
        <span v-if="!connected" class="error">— serveur injoignable</span>
      </h2>
      <div class="chips">
        <span v-for="(p, i) in players" :key="i" class="chip">{{ p }}</span>
      </div>
    </section>

    <section class="right">
      <h2>Messages</h2>
      <MessageList :messages="messages" big />
    </section>
  </main>
</template>

<style scoped>
.host {
  display: flex;
  gap: 24px;
  height: 100vh;
  padding: 16px;
  box-sizing: border-box;
}
.left {
  width: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.right {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
h1 {
  font-size: 32px;
  margin: 0 0 16px;
}
h2 {
  font-size: 18px;
  margin: 24px 0 8px;
}
.right h2 {
  margin-top: 0;
}
.qr {
  background: #fff;
  padding: 16px;
  border-radius: 12px;
  line-height: 0;
}
.url {
  color: #6ea8ff;
  font-size: 12px;
  word-break: break-all;
  text-align: center;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}
.chip {
  background: #23294a;
  padding: 6px 12px;
  border-radius: 16px;
}
</style>
