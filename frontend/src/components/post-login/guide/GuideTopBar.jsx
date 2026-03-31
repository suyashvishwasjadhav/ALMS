import React, { useState } from 'react';
import { Menu, User as UserIcon, LogOut } from 'lucide-react';
import { useAuthStore } from '../../../store/authStore';
import { useGuideUIStore } from '../../../store/guideUIStore';
import NotificationBell from '../shared/NotificationBell';

const SECTION_LABELS = {
  dashboard: 'Dashboard',
  'my-courses': 'My Courses',
  assignments: 'Manage Assignments',
  materials: 'Manage Materials',
  tests: 'Manage Tests',
  proctor: 'Proctor Tests',
  'diagram-eval': 'Diagram Evaluation',
  performance: 'Student Performance',
  messages: 'Messages',
  profile: 'My Profile',
};

export default function GuideTopBar() {
  const { activeSection, toggleSidebar, setActiveSection } = useGuideUIStore();
  const { user, logout } = useAuthStore();
  const [dropdownOpen, setDropdownOpen] = useState(false);

  return (
    <header className="bg-white border-b border-surface-200 h-16 shrink-0 z-40 relative">
      <div className="flex items-center justify-between h-full px-6">
        <div className="flex items-center gap-4">
          <button onClick={toggleSidebar} className="p-2 -ml-2 rounded-lg text-surface-500 hover:bg-surface-100 hover:text-surface-900 md:hidden transition-colors">
            <Menu size={20} />
          </button>
          <div className="hidden sm:flex items-center gap-2 text-sm font-medium">
            <span className="text-surface-400">ALMS</span>
            <span className="text-surface-300">/</span>
            <span className="text-surface-900">{SECTION_LABELS[activeSection] || 'Guide'}</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <NotificationBell
            accentColor="primary"
            onNavigateMessages={() => setActiveSection('messages')}
          />
          <div className="relative">
            <button
              onClick={() => setDropdownOpen((o) => !o)}
              className="flex items-center gap-3 p-1 rounded-full hover:bg-surface-50 transition-colors"
            >
              {user?.profile_photo_url ? (
                <img src={user.profile_photo_url} alt="Guide" className="w-9 h-9 rounded-full object-cover border border-surface-200" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-400 to-indigo-600 flex items-center justify-center text-white font-bold text-sm">
                  {user?.full_name?.charAt(0) || 'G'}
                </div>
              )}
              <div className="hidden md:flex flex-col items-start pr-2">
                <span className="text-sm font-bold text-surface-900 leading-none mb-1">{user?.full_name || 'Guide'}</span>
                <span className="text-xs text-primary-600 font-semibold uppercase tracking-wider leading-none">Guide</span>
              </div>
            </button>
            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-44 bg-white rounded-xl shadow-lg border border-surface-100 overflow-hidden z-50">
                <div className="py-2">
                  <button
                    onClick={() => { setActiveSection('profile'); setDropdownOpen(false); }}
                    className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-surface-600 hover:bg-primary-50 hover:text-primary-600 transition-colors"
                  >
                    <UserIcon size={15} /> My Profile
                  </button>
                  <div className="h-px bg-surface-100 my-1" />
                  <button onClick={logout} className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 font-medium transition-colors">
                    <LogOut size={15} /> Log out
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
