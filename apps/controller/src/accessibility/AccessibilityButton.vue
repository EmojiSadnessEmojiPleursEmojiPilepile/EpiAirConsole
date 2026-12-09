<script setup lang="ts">
import { t } from '../i18n/fr';
import { srcset } from '../skin';
</script>

<template>
  <button type="button" class="accessibility-button icon-button" :aria-label="t.accessibility.open">
    <img alt="" :srcset="srcset('icon/options')" />
  </button>
</template>
