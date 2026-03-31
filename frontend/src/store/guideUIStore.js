import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useGuideUIStore = create(
  persist(
    (set) => ({
      activeSection: 'dashboard',
      selectedCourseId: null,
      selectedCourseName: '',
      sidebarCollapsed: false,

      setActiveSection: (section) => set({ activeSection: section }),
      selectCourse: (id, name) => set({ selectedCourseId: id, selectedCourseName: name }),
      clearCourse: () => set({ selectedCourseId: null, selectedCourseName: '' }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    {
      name: 'alms_guide_ui',
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed }),
    },
  ),
);
