import api from "./api";

export const dashboardService = {
  getAdminStats: () => api.get("/organisations/dashboard-stats/"),

  sendChatbotMessage: (message, history = []) =>
    api.post("/organisations/chatbot/", { message, history }),

  sendGuideChatbotMessage: (message, history = []) =>
    api.post("/organisations/guide-chatbot/", { message, history }),

  sendStudentChatbotMessage: (message, history = []) =>
    api.post("/organisations/student-chatbot/", { message, history }),
};
