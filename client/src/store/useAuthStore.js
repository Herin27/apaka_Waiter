import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import api from '../api/axios';

const syncStaffToken = (token) => {
  try {
    if (typeof window !== 'undefined') {
      if (token) {
        localStorage.setItem('aw_token', token);
      } else {
        localStorage.removeItem('aw_token');
      }
    }
  } catch {}
};

export const useAuthStore = create(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      hasHydrated: false,

      login: async (email, password) => {
        set({ isLoading: true });
        try {
          const res = await api.post('/auth/login', { email, password });
          const { token, user } = res.data.data;
          syncStaffToken(token);
          set({
            user,
            token,
            isAuthenticated: true,
            isLoading: false,
          });
          return user;
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      fetchMe: async () => {
        const token =
          get().token ||
          (typeof window !== 'undefined' ? localStorage.getItem('aw_token') : null);
        if (!token) {
          set({ hasHydrated: true });
          return null;
        }
        try {
          const res = await api.get('/auth/me', {
            headers: { Authorization: `Bearer ${token}` },
          });
          const fetchedUser = res.data.data.user;
          const prevUser = get().user;
          const mergedUser = {
            ...prevUser,
            ...fetchedUser,
            allowedScreens:
              Array.isArray(fetchedUser?.allowedScreens) && fetchedUser.allowedScreens.length > 0
                ? fetchedUser.allowedScreens
                : prevUser?.allowedScreens || [],
          };
          syncStaffToken(token);
          set({ user: mergedUser, token, isAuthenticated: true, hasHydrated: true });
          return mergedUser;
        } catch (err) {
          // Only clear session on explicit 401/403 auth rejection, not transient network/CORS hiccups
          const status = err?.response?.status;
          if (status === 401 || status === 403) {
            syncStaffToken(null);
            set({ user: null, token: null, isAuthenticated: false, hasHydrated: true });
          } else {
            set({ hasHydrated: true });
          }
          return get().user;
        }
      },

      logout: async () => {
        try {
          await api.post('/auth/logout');
        } catch {
          // Ignore network error on logout
        } finally {
          syncStaffToken(null);
          set({ user: null, token: null, isAuthenticated: false });
        }
      },

      clearAuth: () => {
        syncStaffToken(null);
        set({ user: null, token: null, isAuthenticated: false });
      },
    }),
    {
      name: 'aapka-waiter-auth',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.token) {
          syncStaffToken(state.token);
        }
        useAuthStore.setState({ hasHydrated: true });
      },
    }
  )
);
