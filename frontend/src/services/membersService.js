import api from './api';

export const membersService = {
  // ── Guides ──────────────────────────────────────────────────────────────
  listGuides: (params = {}) =>
    api.get('/users/guides/', { params }),

  addGuide: (payload) =>
    api.post('/users/guides/', payload),

  bulkUploadGuides: (formData) =>
    api.post('/users/guides/bulk-upload/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  getGuide: (id) =>
    api.get(`/users/guides/${id}/`),

  updateGuide: (id, payload) =>
    api.patch(`/users/guides/${id}/`, payload),

  deleteGuide: (id) =>
    api.delete(`/users/guides/${id}/`),

  resendGuideInvite: (id) =>
    api.post(`/users/guides/${id}/resend-invite/`),

  // ── Students ─────────────────────────────────────────────────────────────
  listStudents: (params = {}) =>
    api.get('/users/students/', { params }),

  addStudent: (payload) =>
    api.post('/users/students/', payload),

  bulkUploadStudents: (formData) =>
    api.post('/users/students/bulk-upload/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  getStudent: (id) =>
    api.get(`/users/students/${id}/`),

  updateStudent: (id, payload) =>
    api.patch(`/users/students/${id}/`, payload),

  deleteStudent: (id) =>
    api.delete(`/users/students/${id}/`),

  resendStudentInvite: (id) =>
    api.post(`/users/students/${id}/resend-invite/`),

  // ── Custom Columns ────────────────────────────────────────────────────────
  listColumns: (targetType) =>
    api.get('/users/custom-columns/', { params: { target_type: targetType } }),

  createColumn: (payload) =>
    api.post('/users/custom-columns/', payload),

  deleteColumn: (id) =>
    api.delete(`/users/custom-columns/${id}/`),
};
