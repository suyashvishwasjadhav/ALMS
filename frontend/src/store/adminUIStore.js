// src/store/adminUIStore.js
import { create } from "zustand";
import { persist } from "zustand/middleware";

export const useAdminUIStore = create(
  persist(
    (set) => ({
      activeSection: "dashboard",
      sidebarCollapsed: false,
      statsRefreshKey: 0,
      setActiveSection: (section) => set({ activeSection: section }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      triggerStatsRefresh: () => set((s) => ({ statsRefreshKey: s.statsRefreshKey + 1 })),
    }),
    {
      name: "alms_admin_ui",
      partialize: (state) => ({ sidebarCollapsed: state.sidebarCollapsed }),
    }
  )
);
