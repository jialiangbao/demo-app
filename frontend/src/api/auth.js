import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function loginApi(username, password) {
  const { data } = await api.post('/auth/login/', { username, password });
  return data;
}

export async function registerApi(username, email, password) {
  const { data } = await api.post('/auth/register/', {
    username, email, password,
  });
  return data;
}

export async function getProfile() {
  const { data } = await api.get('/auth/profile/');
  return data;
}

export default api;
