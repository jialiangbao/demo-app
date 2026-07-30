import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { loginApi, registerApi, getProfile } from '@/api/auth';

export const useUserStore = defineStore('user', () => {
  const user = ref(null);
  const accessToken = ref(localStorage.getItem('accessToken') || null);
  const refreshToken = ref(localStorage.getItem('refreshToken') || null);

  const isLoggedIn = computed(() => !!accessToken.value);
  const username = computed(() => user.value?.username || '');

  function setTokens(access, refresh) {
    accessToken.value = access;
    refreshToken.value = refresh;
    localStorage.setItem('accessToken', access);
    localStorage.setItem('refreshToken', refresh);
  }

  function clearTokens() {
    accessToken.value = null;
    refreshToken.value = null;
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
  }

  async function login(username, password) {
    const data = await loginApi(username, password);
    setTokens(data.tokens.access, data.tokens.refresh);
    user.value = data.user;
    return data;
  }

  async function register(username, email, password) {
    const data = await registerApi(username, email, password);
    setTokens(data.tokens.access, data.tokens.refresh);
    user.value = data.user;
    return data;
  }

  async function fetchProfile() {
    if (!accessToken.value) return;
    try {
      const data = await getProfile();
      user.value = data;
    } catch {
      clearTokens();
    }
  }

  function logout() {
    user.value = null;
    clearTokens();
  }

  return {
    user, accessToken, refreshToken, isLoggedIn, username,
    login, register, fetchProfile, logout, setTokens, clearTokens,
  };
});
