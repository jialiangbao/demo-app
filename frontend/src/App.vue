<template>
  <div id="app">
    <header class="app-header">
      <div class="header-left">
        <h1 class="app-title">Demo App</h1>
      </div>
      <div class="header-right">
        <LanguageSwitcher />
        <template v-if="userStore.isLoggedIn">
          <span class="user-greeting">{{ userStore.username }}</span>
          <button class="btn-logout" @click="handleLogout">
            {{ $t('logout') }}
          </button>
        </template>
      </div>
    </header>
    <main class="app-main">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { useUserStore } from '@/store/user';
import { useRouter } from 'vue-router';
import LanguageSwitcher from '@/components/LanguageSwitcher.vue';

const userStore = useUserStore();
const router = useRouter();

function handleLogout() {
  userStore.logout();
  router.push('/login');
}
</script>

<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: #f5f5f5;
  color: #333;
}
.app-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 24px;
  height: 56px;
  background: #fff;
  border-bottom: 1px solid #e0e0e0;
  box-shadow: 0 1px 3px rgba(0,0,0,0.08);
}
.app-title { font-size: 20px; color: #1a73e8; }
.header-right { display: flex; align-items: center; gap: 16px; }
.user-greeting { font-size: 14px; color: #666; }
.btn-logout {
  padding: 6px 16px;
  border: 1px solid #d32f2f;
  border-radius: 4px;
  background: #fff;
  color: #d32f2f;
  cursor: pointer;
  font-size: 13px;
}
.btn-logout:hover { background: #d32f2f; color: #fff; }
.app-main {
  max-width: 900px;
  margin: 32px auto;
  padding: 0 16px;
}
</style>
