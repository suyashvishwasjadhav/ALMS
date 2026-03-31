import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useStudentUIStore = create(
  persist(
    (set) => ({
      activeSection: 'dashboard',
      selectedCourseId: null,
      selectedCourseName: '',
      sidebarCollapsed: false,
      /** True while taking a test (proctor or normal) — hides global UI like the chatbot. */
      examFocusMode: false,

      setActiveSection: (section) => set({ activeSection: section }),
      setExamFocusMode: (examFocusMode) => set({ examFocusMode }),
      selectCourse: (id, name) => set({ selectedCourseId: id, selectedCourseName: name }),
      clearCourse: () => set({ selectedCourseId: null, selectedCourseName: '' }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    {
      name: 'alms_student_ui',
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed }),
    },
  ),
);
