import { create } from 'zustand';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const superApi = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

superApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('aw_super_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const useSuperAuthStore = create((set) => ({
  superUser: null,
  token: localStorage.getItem('aw_super_token') || null,
  loading: true,

  setSession: ({ token, user }) => {
    if (token) {
      localStorage.setItem('aw_super_token', token);
    }
    set({ token, superUser: user, loading: false });
  },

  fetchSuperMe: async () => {
    try {
      const res = await superApi.get('/super/auth/me');
      set({ superUser: res.data.data.user, loading: false });
    } catch {
      localStorage.removeItem('aw_super_token');
      set({ superUser: null, token: null, loading: false });
    }
  },

  logout: async () => {
    try {
      await superApi.post('/super/auth/logout');
    } catch {}
    localStorage.removeItem('aw_super_token');
    set({ superUser: null, token: null, loading: false });
  },
}));

export { superApi };
