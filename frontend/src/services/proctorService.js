import api from "./api";

export const proctorService = {
  startSession: (testId) =>
    api.post("/proctoring/start-session/", { test_id: testId }),

  getSessionStatus: (sessionId) =>
    api.get(`/proctoring/sessions/${sessionId}/status/`),

  getAnalytics: (sessionId) =>
    api.get(`/proctoring/sessions/${sessionId}/analytics/`),

  forceTerminate: (sessionId, reason) =>
    api.post(`/proctoring/sessions/${sessionId}/terminate/`, { reason }),

  getTestSessions: (testId) =>
    api.get(`/proctoring/tests/${testId}/sessions/`),
};
