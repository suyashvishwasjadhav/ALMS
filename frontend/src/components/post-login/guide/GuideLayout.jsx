import React, { useEffect } from 'react';
import GuideSidebar from './GuideSidebar';
import GuideTopBar from './GuideTopBar';
import AdminChatbot from '../admin/AdminChatbot';
import { useMessagingStore } from '../../../store/messagingStore';
import { messagingService } from '../../../services/messagingService';

export default function GuideLayout({ children }) {
  const setTotalUnread = useMessagingStore((s) => s.setTotalUnread);
  const setThreads = useMessagingStore((s) => s.setThreads);

  useEffect(() => {
    messagingService.getInbox().then((res) => {
      const data = res.data?.data ?? res.data;
      setThreads(data.threads ?? []);
      setTotalUnread(data.total_unread ?? 0);
    }).catch(() => {});
  }, [setThreads, setTotalUnread]);

  return (
    <div className="flex h-screen bg-surface-50 overflow-hidden">
      <GuideSidebar />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <GuideTopBar />
        <main className="flex-1 overflow-y-auto p-6 min-h-0">
          {children}
        </main>
      </div>
      {/* Reuse ARIA chatbot — shared endpoint auto-selects guide system prompt */}
      <AdminChatbot />
    </div>
  );
}
