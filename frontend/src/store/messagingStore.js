import { create } from 'zustand';

export const useMessagingStore = create((set, get) => ({
  totalUnread: 0,
  threads: [],
  activeThreadId: null,

  setTotalUnread: (count) => set({ totalUnread: Math.max(0, Number(count) || 0) }),
  incrementUnread: () => set((s) => ({ totalUnread: s.totalUnread + 1 })),
  setThreads: (threads) => set({ threads: Array.isArray(threads) ? threads : [] }),
  setActiveThread: (id) => set({ activeThreadId: id }),
  upsertThreadFromMessage: (message, currentUserId) => {
    const state = get();
    const mine = String(message.sender_id) === String(currentUserId);
    const otherId = mine ? String(message.recipient_id) : String(message.sender_id);
    const existing = state.threads.find((t) => String(t.other_user?.id) === otherId);

    if (existing) {
      const updated = state.threads
        .map((t) => {
          if (t.thread_id !== existing.thread_id) return t;
          return {
            ...t,
            last_message_preview: message.content?.slice(0, 200) || '',
            last_message_at: message.sent_at,
            unread_count: mine ? t.unread_count : (state.activeThreadId === t.thread_id ? 0 : t.unread_count + 1),
          };
        })
        .sort((a, b) => new Date(b.last_message_at) - new Date(a.last_message_at));
      set({ threads: updated });
      return;
    }
  },
  markThreadRead: (threadId) =>
    set((s) => {
      const found = s.threads.find((t) => t.thread_id === threadId);
      const dec = found?.unread_count ?? 0;
      return {
        threads: s.threads.map((t) => (t.thread_id === threadId ? { ...t, unread_count: 0 } : t)),
        totalUnread: Math.max(0, s.totalUnread - dec),
      };
    }),
}));
