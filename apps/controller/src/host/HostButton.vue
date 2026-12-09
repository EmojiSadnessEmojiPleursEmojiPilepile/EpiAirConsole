<script setup lang="ts">
import { t } from '../i18n/fr';
import { srcset } from '../skin';
</script>

<template>
  <button type="button" class="host-button icon-button" :aria-label="t.host.open">
    <img alt="" :srcset="srcset('icon/crown')" />
  </button>
</template>
