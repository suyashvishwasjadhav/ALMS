import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      googleTempProfile: null, // Stores profile during registration steps

      setAuth: ({ user, accessToken, refreshToken }) => set({
        user,
        accessToken,
        refreshToken,
        isAuthenticated: true,
      }),

      clearAuth: () => set({
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
      }),

      logout: () => {
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
        });
        // You could also trigger api calls here if needed in the future
      },

      setGoogleTempProfile: (profile) => set({ googleTempProfile: profile }),
      clearGoogleTempProfile: () => set({ googleTempProfile: null }),
    }),
    {
      name: 'alms_auth',
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated,
        // googleTempProfile is intentionally excluded — session-only state
      }),
    }
  )
);
