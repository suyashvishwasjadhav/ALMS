import React from 'react';
import { useGuideUIStore } from '../../../store/guideUIStore';
import { useAuthStore } from '../../../store/authStore';
import { useMessagingStore } from '../../../store/messagingStore';
import {
  Home, BookOpen, ClipboardList, Upload, FileText, Shield,
  PenTool, BarChart2, MessageSquare, User, LogOut,
  ChevronLeft, ChevronRight,
} from 'lucide-react';

const NAV = [
  { section: 'dashboard', icon: Home, label: 'Dashboard' },
  { section: 'my-courses', icon: BookOpen, label: 'My Courses' },
  { section: 'assignments', icon: ClipboardList, label: 'Manage Assignments' },
  { section: 'materials', icon: Upload, label: 'Manage Materials' },
  { section: 'tests', icon: FileText, label: 'Manage Tests' },
  { section: 'proctor', icon: Shield, label: 'Proctor Tests' },
  { section: 'diagram-eval', icon: PenTool, label: 'Diagram Evaluation' },
  { section: 'performance', icon: BarChart2, label: 'Student Performance' },
  { section: 'messages', icon: MessageSquare, label: 'Messages' },
  { section: 'profile', icon: User, label: 'My Profile' },
];

export default function GuideSidebar() {
  const { activeSection, setActiveSection, sidebarCollapsed, toggleSidebar } = useGuideUIStore();
  const { user, logout } = useAuthStore();
  const totalUnread = useMessagingStore((s) => s.totalUnread);

  const w = sidebarCollapsed ? 'w-16' : 'w-60';

  return (
    <aside className={`${w} shrink-0 bg-surface-900 text-white flex flex-col h-screen sticky top-0 transition-all duration-300 z-30`}>
      {/* Logo row */}
      <div className={`flex items-center h-16 border-b border-white/10 ${sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-4'}`}>
        {!sidebarCollapsed && (
          <div>
            <p className="text-xs font-bold text-white/40 uppercase tracking-widest">Guide</p>
            <p className="text-sm font-black italic truncate max-w-[140px]">{user?.organisation_name || 'ALMS'}</p>
          </div>
        )}
        <button onClick={toggleSidebar} className="p-1.5 rounded-lg hover:bg-white/10 text-white/50 hover:text-white transition-colors">
          {sidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-3 space-y-0.5 px-2">
        {NAV.map(({ section, icon: Icon, label }) => {
          const active = activeSection === section;
          return (
            <button
              key={section}
              onClick={() => setActiveSection(section)}
              title={sidebarCollapsed ? label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm font-semibold transition-colors ${
                active ? 'bg-primary-600 text-white' : 'text-white/60 hover:bg-white/10 hover:text-white'
              }`}
            >
              <div className="relative shrink-0">
                <Icon size={18} />
                {section === 'messages' && totalUnread > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">
                    {totalUnread > 9 ? '9+' : totalUnread}
                  </span>
                )}
              </div>
              {!sidebarCollapsed && <span className="truncate">{label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Logout */}
      <div className="p-2 border-t border-white/10">
        <button
          onClick={logout}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors"
        >
          <LogOut size={18} className="shrink-0" />
          {!sidebarCollapsed && 'Log out'}
        </button>
      </div>
    </aside>
  );
}
