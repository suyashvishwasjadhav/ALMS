import React, { useState } from "react";
import { Menu, User as UserIcon, LogOut, Settings } from "lucide-react";
import { useAuthStore } from "../../../store/authStore";
import { useAdminUIStore } from "../../../store/adminUIStore";
import NotificationBell from "../shared/NotificationBell";

export default function AdminTopBar() {
  const toggleSidebar = useAdminUIStore((s) => s.toggleSidebar);
  const activeSection = useAdminUIStore((s) => s.activeSection);
  const setActiveSection = useAdminUIStore((s) => s.setActiveSection);
  const logout = useAuthStore((s) => s.logout);
  const user = useAuthStore((s) => s.user);

  const [dropdownOpen, setDropdownOpen] = useState(false);

  const breadcrumbName = activeSection === 'dashboard'
    ? 'Dashboard'
    : `Manage ${activeSection.charAt(0).toUpperCase() + activeSection.slice(1)}`;

  return (
    <header className="bg-white border-b border-surface-200 h-16 shrink-0 z-40 relative transition-all duration-300">
      <div className="flex items-center justify-between h-full px-6">

        <div className="flex items-center space-x-4">
          <button onClick={toggleSidebar} className="p-2 -ml-2 rounded-lg text-surface-500 hover:bg-surface-100 hover:text-surface-900 md:hidden transition-colors">
            <Menu size={20} />
          </button>
          <div className="hidden sm:flex items-center space-x-2 text-sm font-medium">
            <span className="text-surface-400">ALMS</span>
            <span className="text-surface-300">/</span>
            <span className="text-surface-900">{breadcrumbName}</span>
          </div>
        </div>

        <div className="flex items-center space-x-4 sm:space-x-6">
          <NotificationBell
            accentColor="primary"
            onNavigateMessages={() => setActiveSection('messages')}
          />

          <div className="relative">
            <button
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="flex items-center space-x-3 p-1 rounded-full hover:bg-surface-50 transition-colors"
            >
              {user?.profile_photo_url ? (
                <img src={user.profile_photo_url} alt="Admin profile" className="w-9 h-9 rounded-full object-cover border border-surface-200 shadow-sm" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-400 to-indigo-600 flex items-center justify-center text-white font-bold text-sm shadow-sm">
                  {user?.full_name?.charAt(0) || "A"}
                </div>
              )}
              <div className="hidden md:flex flex-col items-start pr-2">
                <span className="text-sm font-bold text-surface-900 leading-none mb-1">{user?.full_name || "Admin"}</span>
                <span className="text-xs text-primary-600 font-semibold uppercase tracking-wider leading-none">Admin</span>
              </div>
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-surface-100 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="py-2">
                  <button
                    onClick={() => { setActiveSection('profile'); setDropdownOpen(false); }}
                    className="flex items-center space-x-3 w-full px-4 py-2.5 text-sm text-surface-600 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                  >
                    <UserIcon size={16} />
                    <span>My Profile</span>
                  </button>
                  <button
                    onClick={() => { setActiveSection('profile'); setDropdownOpen(false); }}
                    className="flex items-center space-x-3 w-full px-4 py-2.5 text-sm text-surface-600 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                  >
                    <Settings size={16} />
                    <span>Org Settings</span>
                  </button>
                  <div className="h-px bg-surface-100 my-1"></div>
                  <button
                    onClick={logout}
                    className="flex items-center space-x-3 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 font-medium transition-colors"
                  >
                    <LogOut size={16} />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
