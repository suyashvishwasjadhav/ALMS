import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../../../store/authStore";
import { useAdminUIStore } from "../../../store/adminUIStore";
import AdminSidebar from "./AdminSidebar";
import AdminTopBar from "./AdminTopBar";
import { useMessagingStore } from "../../../store/messagingStore";
import { messagingService } from "../../../services/messagingService";

export default function AdminLayout({ children }) {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const sidebarCollapsed = useAdminUIStore((s) => s.sidebarCollapsed);
  const setTotalUnread = useMessagingStore((s) => s.setTotalUnread);
  const setThreads = useMessagingStore((s) => s.setThreads);

  useEffect(() => {
    if (user && user.role !== "admin") {
      const map = { guide: "/guide-dashboard", student: "/student-dashboard" };
      navigate(map[user.role] ?? "/login", { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    messagingService.getInbox().then((res) => {
      const data = res.data?.data ?? res.data;
      setThreads(data.threads ?? []);
      setTotalUnread(data.total_unread ?? 0);
    }).catch(() => {});
  }, [setThreads, setTotalUnread]);

  return (
    <div className="flex h-screen overflow-hidden bg-surface-50 text-surface-900 font-sans">
      <AdminSidebar />
      <div 
        className="flex flex-col flex-1 min-w-0 transition-all duration-300 bg-surface-50 relative"
      >
        <AdminTopBar />
        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
