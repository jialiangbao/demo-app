<template>
  <div class="login-page">
    <div class="login-card">
      <h2 class="login-title">{{ isRegister ? $t('register') : $t('login') }}</h2>

      <form class="login-form" @submit.prevent="handleSubmit">
        <div class="form-field">
          <label>{{ $t('username') }}</label>
          <input
            v-model="form.username"
            type="text"
            required
            autocomplete="username"
          />
        </div>

        <div v-if="isRegister" class="form-field">
          <label>{{ $t('email') }}</label>
          <input v-model="form.email" type="email" />
        </div>

        <div class="form-field">
          <label>{{ $t('password') }}</label>
          <input
            v-model="form.password"
            type="password"
            required
            autocomplete="current-password"
          />
        </div>

        <div v-if="errorMsg" class="error-msg">{{ errorMsg }}</div>

        <button type="submit" class="btn-submit" :disabled="loading">
          {{ loading ? '...' : (isRegister ? $t('register') : $t('login')) }}
        </button>
      </form>

      <div class="toggle-link">
        <span v-if="!isRegister">
          {{ $t('noAccount') }}
          <a href="#" @click.prevent="toggleMode">{{ $t('registerNow') }}</a>
        </span>
        <span v-else>
          {{ $t('hasAccount') }}
          <a href="#" @click.prevent="toggleMode">{{ $t('loginNow') }}</a>
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useUserStore } from '@/store/user';

const { t } = useI18n();
const router = useRouter();
const userStore = useUserStore();

const isRegister = ref(false);
const loading = ref(false);
const errorMsg = ref('');

const form = reactive({
  username: '',
  email: '',
  password: '',
});

function toggleMode() {
  isRegister.value = !isRegister.value;
  errorMsg.value = '';
}

async function handleSubmit() {
  errorMsg.value = '';
  loading.value = true;
  try {
    if (isRegister.value) {
      await userStore.register(form.username, form.email, form.password);
    } else {
      await userStore.login(form.username, form.password);
    }
    router.push('/dashboard');
  } catch (err) {
    const data = err.response?.data;
    if (data?.detail) {
      errorMsg.value = data.detail;
    } else if (data) {
      const firstKey = Object.keys(data)[0];
      errorMsg.value = Array.isArray(data[firstKey])
        ? data[firstKey][0]
        : data[firstKey];
    } else {
      errorMsg.value = err.message;
    }
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-page {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: calc(100vh - 120px);
}
.login-card {
  background: #fff;
  padding: 40px;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0,0,0,0.1);
  width: 100%;
  max-width: 400px;
}
.login-title {
  text-align: center;
  margin-bottom: 24px;
  font-size: 24px;
  color: #1a73e8;
}
.form-field { margin-bottom: 16px; }
.form-field label {
  display: block;
  margin-bottom: 6px;
  font-size: 14px;
  color: #555;
}
.form-field input {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #ddd;
  border-radius: 4px;
  font-size: 14px;
  transition: border-color 0.2s;
}
.form-field input:focus {
  outline: none;
  border-color: #1a73e8;
}
.error-msg {
  color: #d32f2f;
  font-size: 13px;
  margin-bottom: 12px;
  padding: 8px 12px;
  background: #ffeaea;
  border-radius: 4px;
}
.btn-submit {
  width: 100%;
  padding: 12px;
  border: none;
  border-radius: 4px;
  background: #1a73e8;
  color: #fff;
  font-size: 16px;
  cursor: pointer;
  transition: background 0.2s;
}
.btn-submit:hover { background: #1557b0; }
.btn-submit:disabled { opacity: 0.6; cursor: not-allowed; }
.toggle-link {
  text-align: center;
  margin-top: 16px;
  font-size: 14px;
  color: #666;
}
.toggle-link a { color: #1a73e8; text-decoration: none; }
.toggle-link a:hover { text-decoration: underline; }
</style>
