import { create } from 'zustand';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

const superApi = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

const RISKY = [
  [/\/pause$/, 'Pause this hotel?'],
  [/\/suspend$/, 'Suspend this hotel? Its staff will be blocked.'],
  [/\/cancel$/, 'Cancel this hotel account?'],
  [/\/toggle-status$/, 'Change this hotel’s status?'],
  [/\/bulk$/, 'Apply this action to all selected hotels?'],
  [/\/mark-paid$/, 'Mark this invoice as PAID?'],
  [/\/billing\/run-job$/, 'Run billing now? It may send reminders and pause overdue hotels.'],
  [/\/reset-admin-password$/, 'Reset this hotel’s admin password?'],
];

superApi.interceptors.request.use((config) => {
  const stop = (message) => Promise.reject(Object.assign(new Error(message), { response: { data: { message } } }));
  const risky = config.method === 'post' || config.method === 'patch' ? RISKY.find(([path]) => path.test(config.url)) : null;
  if (risky) {
    const data = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    if (config.url.endsWith('/mark-paid') && data?.method !== 'CASH' && !String(data?.reference || '').trim()) {
      return stop('Type the payment reference number first.');
    }
    if (!window.confirm(risky[1])) return stop('Nothing was changed.');
  }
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
