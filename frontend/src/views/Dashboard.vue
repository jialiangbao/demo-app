<template>
  <div class="dashboard">
    <h2>{{ $t('dashboard') }}</h2>
    <p class="welcome">{{ $t('welcomeMessage', { username: userStore.username }) }}</p>

    <div class="profile-card">
      <h3>{{ $t('profileInfo') }}</h3>
      <div class="info-row">
        <span class="label">{{ $t('userId') }}</span>
        <span>{{ user?.id }}</span>
      </div>
      <div class="info-row">
        <span class="label">{{ $t('username') }}</span>
        <span>{{ user?.username }}</span>
      </div>
      <div class="info-row" v-if="user?.email">
        <span class="label">{{ $t('email') }}</span>
        <span>{{ user.email }}</span>
      </div>
      <div class="info-row" v-if="user?.date_joined">
        <span class="label">{{ $t('joinedDate') }}</span>
        <span>{{ formatDate(user.date_joined) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, computed } from 'vue';
import { useUserStore } from '@/store/user';
import { useI18n } from 'vue-i18n';

const { locale } = useI18n();
const userStore = useUserStore();
const user = computed(() => userStore.user);

function formatDate(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString(
    locale.value === 'zh-CN' ? 'zh-CN' : 'en-US',
    { year: 'numeric', month: 'long', day: 'numeric' }
  );
}

onMounted(async () => {
  if (!userStore.user) {
    await userStore.fetchProfile();
  }
});
</script>

<style scoped>
.dashboard { padding: 20px; }
.dashboard h2 { font-size: 24px; margin-bottom: 8px; }
.welcome { color: #666; margin-bottom: 24px; font-size: 16px; }
.profile-card {
  background: #fff;
  border-radius: 8px;
  padding: 24px;
  box-shadow: 0 1px 6px rgba(0,0,0,0.08);
}
.profile-card h3 { font-size: 18px; margin-bottom: 16px; color: #333; }
.info-row {
  display: flex;
  padding: 10px 0;
  border-bottom: 1px solid #f0f0f0;
  font-size: 14px;
}
.info-row:last-child { border-bottom: none; }
.label { width: 120px; color: #888; flex-shrink: 0; }
</style>
