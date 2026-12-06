<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import type { ChatMessage } from '../types';

const props = defineProps<{ messages: ChatMessage[]; big?: boolean }>();
const box = ref<HTMLElement | null>(null);

watch(
  () => props.messages.length,
  async () => {
    await nextTick();
    box.value?.scrollTo({ top: box.value.scrollHeight, behavior: 'smooth' });
  },
);
</script>

<template>
  <div ref="box" class="list">
    <p v-if="!messages.length" class="muted">Aucun message pour l'instant…</p>
    <div v-for="m in messages" :key="m.id" class="msg" :class="{ big }">
      <div class="name">{{ m.name }}</div>
      <div class="text">{{ m.text }}</div>
    </div>
  </div>
</template>

<style scoped>
.list {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}
.msg {
  background: #1a1f38;
  padding: 10px;
  border-radius: 10px;
  margin-bottom: 8px;
}
.name {
  color: #6ea8ff;
  font-weight: 700;
  font-size: 13px;
}
.text {
  color: #fff;
  font-size: 16px;
  word-break: break-word;
}
.msg.big .name {
  font-size: 18px;
}
.msg.big .text {
  font-size: 22px;
}
</style>
