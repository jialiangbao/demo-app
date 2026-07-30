<template>
  <div class="lang-switcher">
    <select v-model="currentLocale" @change="switchLang">
      <option value="en">English</option>
      <option value="zh-CN">简体中文</option>
    </select>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';

const { locale } = useI18n();
const currentLocale = ref(locale.value);

function switchLang() {
  locale.value = currentLocale.value;
  localStorage.setItem('locale', currentLocale.value);
}
</script>

<style scoped>
.lang-switcher select {
  padding: 4px 8px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 13px;
  background: #fff;
  cursor: pointer;
}
</style>
