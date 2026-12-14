import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import i18n from '../i18n';

const applyI18nLanguage = (lang) => {
  const valid = ['en', 'hi', 'gu'].includes(lang) ? lang : 'en';
  if (i18n.language !== valid) {
    i18n.changeLanguage(valid).catch(() => {});
  }
  return valid;
};

export const useUIStore = create(
  persist(
    (set) => ({
      soundEnabled: true,
      language: 'en',
      socketConnected: false,
      kdsStation: 'ALL',
      waiterViewMode: 'map', // 'map' | 'list'

      toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
      setSoundEnabled: (enabled) => set({ soundEnabled: Boolean(enabled) }),
      setLanguage: (language) => {
        const valid = applyI18nLanguage(language);
        set({ language: valid });
      },
      setSocketConnected: (connected) => set({ socketConnected: Boolean(connected) }),
      setKdsStation: (kdsStation) => set({ kdsStation }),
      setWaiterViewMode: (waiterViewMode) => set({ waiterViewMode }),
    }),
    {
      name: 'aapka-waiter-ui',
      partialize: (state) => ({
        soundEnabled: state.soundEnabled,
        language: state.language,
        kdsStation: state.kdsStation,
        waiterViewMode: state.waiterViewMode,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.language) {
          applyI18nLanguage(state.language);
        }
      },
    }
  )
);
