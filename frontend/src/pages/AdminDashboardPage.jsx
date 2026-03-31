import React from "react";
import AdminLayout from "../components/post-login/admin/AdminLayout";
import AdminWelcomeScreen from "../components/post-login/admin/AdminWelcomeScreen";
import AdminChatbot from "../components/post-login/admin/AdminChatbot";
import ManageGuides from "../components/post-login/admin/ManageGuides";
import ManageStudents from "../components/post-login/admin/ManageStudents";
import ManageCourses from "../components/post-login/admin/ManageCourses";
import MessagingPanel from "../components/post-login/shared/MessagingPanel";
import ProfilePage from "../components/post-login/shared/ProfilePage";
import { useAdminUIStore } from "../store/adminUIStore";
import { ErrorBoundary } from "../components/shared/ErrorBoundary";

export default function AdminDashboardPage() {
  const activeSection = useAdminUIStore(s => s.activeSection);

  const renderSection = () => {
    switch (activeSection) {
      case 'dashboard': return <AdminWelcomeScreen />;
      case 'guides':    return <ManageGuides />;
      case 'students':  return <ManageStudents />;
      case 'courses':   return <ManageCourses />;
      case 'messages':  return <MessagingPanel />;
      case 'profile':   return <ProfilePage />;
      default:          return <AdminWelcomeScreen />;
    }
  };

  return (
    <AdminLayout>
      <ErrorBoundary key={activeSection}>
        {renderSection()}
      </ErrorBoundary>
      <AdminChatbot />
    </AdminLayout>
  );
}
