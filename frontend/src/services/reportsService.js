import api from './api';

export const reportsService = {
  getPerformance: (courseId, params = {}) =>
    api.get('/reports/performance/', { params: { course_id: courseId, ...params } }),

  getStudentAISummary: (studentId, courseId) =>
    api.get(`/reports/performance/${studentId}/summary/`, {
      params: { course_id: courseId },
    }),

  overrideMark: (type, id, score, note = '') =>
    api.patch('/reports/override/', { type, id, score, note }),

  // Phase 14 — export
  exportStudentReport: (studentId, courseId, format = 'pdf', includeAI = false) =>
    api.post('/reports/export/student/', {
      student_id: studentId,
      course_id: courseId,
      format,
      include_ai_summary: includeAI,
    }),

  exportCourseGradeSheet: (courseId, format = 'pdf') =>
    api.post('/reports/export/course/', { course_id: courseId, format }),

  exportTestResults: (testId, format = 'csv') =>
    api.post('/reports/export/test/', { test_id: testId, format }),

  pollExportJob: (jobId) =>
    api.get(`/reports/export/job/${jobId}/`),
};
