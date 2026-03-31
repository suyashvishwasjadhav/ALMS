import api from './api';

export const messagingService = {
  getInbox: () => api.get('/messaging/inbox/'),
  getContacts: () => api.get('/messaging/contacts/'),
  startConversation: (recipientId, message) =>
    api.post('/messaging/start/', { recipient_id: recipientId, message }),
  getThreadMessages: (threadId) => api.get(`/messaging/threads/${threadId}/messages/`),
};
