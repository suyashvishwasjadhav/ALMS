import api from './api';

const API_ROOT = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');

/**
 * Multipart generate must not go through the default axios instance: its JSON Content-Type
 * and transformRequest chain can stringify FormData or drop fields, so delivery_mode and
 * files may never reach Django. Native fetch sends FormData as real multipart.
 */
async function postGenerateMultipart(formData) {
  let authData = {};
  try {
    authData = JSON.parse(localStorage.getItem('alms_auth') || '{}');
  } catch {
    /* ignore */
  }
  const token = authData?.state?.accessToken;
  const res = await fetch(`${API_ROOT}/tests/generate/`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body?.error || res.statusText || 'Request failed');
    err.response = { status: res.status, data: body };
    throw err;
  }
  return { data: body };
}

export const testsService = {
  listTests: (courseId) => api.get('/tests/', { params: { course_id: courseId } }),
  generateTest: postGenerateMultipart,
  getGenerationStatus: (taskId) => api.get(`/tests/generation-status/${taskId}/`),
  getTest: (id) => api.get(`/tests/${id}/`),
  updateTest: (id, payload) => api.patch(`/tests/${id}/update/`, payload),
  togglePublish: (id) => api.patch(`/tests/${id}/publish/`),
  /** Guide: open a new in-progress attempt (attempt 2, 3, …) after a student has submitted. */
  allowStudentRetake: (testId, studentId) =>
    api.post(`/tests/${testId}/allow-retake/`, { student_id: studentId }),
  deleteTest: (id) => api.delete(`/tests/${id}/delete/`),
  startAttempt: (testId) => api.post(`/tests/${testId}/start/`),
  submitAttempt: (attemptId, answers) => api.post(`/tests/attempts/${attemptId}/submit/`, { answers }),
  getAttemptResult: (attemptId) => api.get(`/tests/attempts/${attemptId}/result/`),
  getTestResults: (testId) => api.get(`/tests/${testId}/results/`),
};
