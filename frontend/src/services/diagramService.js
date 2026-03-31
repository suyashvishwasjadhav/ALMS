import api from './api';

export const diagramService = {
  listTasks: (courseId) =>
    api.get('/assignments/diagrams/', { params: { course_id: courseId } }),

  createTask: (payload) =>
    api.post('/assignments/diagrams/', payload),

  toggleMarks: (taskId) =>
    api.patch(`/assignments/diagrams/${taskId}/toggle-marks/`),

  getTaskSubmissions: (taskId) =>
    api.get(`/assignments/diagrams/${taskId}/submissions/`),

  submitDiagram: (taskId, formData) =>
    api.post(`/assignments/diagrams/${taskId}/submit/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),

  pollStatus: (submissionId) =>
    api.get(`/assignments/diagrams/submissions/${submissionId}/status/`),

  getSubmissionDetail: (submissionId) =>
    api.get(`/assignments/diagrams/submissions/${submissionId}/`),
};
