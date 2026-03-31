import api from './api';

export const assignmentService = {
  // Guide
  listAssignments: (courseId) =>
    api.get('/assignments/', { params: { course_id: courseId } }),

  createAssignment: (payload) =>
    api.post('/assignments/', payload),

  getAllSubmissions: (assignmentId, params = {}) =>
    api.get(`/assignments/${assignmentId}/submissions/`, { params }),

  getFlaggedSubmissions: (assignmentId) =>
    api.get(`/assignments/${assignmentId}/flagged/`),

  toggleMarksVisibility: (assignmentId) =>
    api.patch(`/assignments/${assignmentId}/toggle-marks/`),

  overrideScore: (submissionId, score, note = '') =>
    api.patch(`/assignments/submissions/${submissionId}/override/`, { score, note }),

  retryEvaluation: (submissionId) =>
    api.post(`/assignments/submissions/${submissionId}/retry/`),

  // Student
  submitAssignment: (assignmentId, formData) =>
    api.post(`/assignments/${assignmentId}/submit/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  getMySubmission: (assignmentId) =>
    api.get(`/assignments/${assignmentId}/my-submission/`),

  getSubmissionDetail: (submissionId) =>
    api.get(`/assignments/submissions/${submissionId}/`),

  pollSubmissionStatus: (submissionId) =>
    api.get(`/assignments/submissions/${submissionId}/status/`),
};
