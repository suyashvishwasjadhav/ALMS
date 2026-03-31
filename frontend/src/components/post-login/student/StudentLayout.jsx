import React, { useEffect } from 'react';
import StudentSidebar from './StudentSidebar';
import StudentTopBar from './StudentTopBar';
import AdminChatbot from '../admin/AdminChatbot';
import { useMessagingStore } from '../../../store/messagingStore';
import { useStudentUIStore } from '../../../store/studentUIStore';
import { messagingService } from '../../../services/messagingService';

export default function StudentLayout({ children }) {
  const examFocusMode = useStudentUIStore((s) => s.examFocusMode);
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
      <StudentSidebar />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <StudentTopBar />
        <main className="flex-1 overflow-y-auto p-6 min-h-0">
          {children}
        </main>
      </div>
      {/* Hidden during proctored / in-progress tests so it does not cover the exam UI */}
      {!examFocusMode && <AdminChatbot />}
    </div>
  );
}
