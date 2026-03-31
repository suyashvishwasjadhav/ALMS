import React, { useEffect, useState } from "react";
import { useAdminUIStore } from "../../../store/adminUIStore";
import { useAuthStore } from "../../../store/authStore";
import { useMessagingStore } from "../../../store/messagingStore";
import { dashboardService } from "../../../services/dashboardService";
import { 
  Home, 
  Users, 
  GraduationCap, 
  BookOpen, 
  MessageSquare, 
  User, 
  LogOut, 
  BarChart2, 
  CreditCard,
  Lock,
  ChevronLeft,
  ChevronRight
} from "lucide-react";

export default function AdminSidebar() {
  const { activeSection, setActiveSection, sidebarCollapsed, toggleSidebar, statsRefreshKey } = useAdminUIStore();
  const logout = useAuthStore((s) => s.logout);
  const user = useAuthStore((s) => s.user);
  
  const [canCreateCourses, setCanCreateCourses] = useState(false);
  const totalUnread = useMessagingStore((s) => s.totalUnread);

  useEffect(() => {
    // Fetch stats to update sidebar lock states
    dashboardService.getAdminStats().then(res => {
      if (res.data?.success) {
        setCanCreateCourses(res.data.data.stats.can_create_courses);
      }
    }).catch(console.error);
  }, [statsRefreshKey]);

  const navItems = [
    { section: "dashboard", icon: Home, label: "Dashboard", enabled: true },
    { section: "guides", icon: Users, label: "Manage Guides", enabled: true },
    { section: "students", icon: GraduationCap, label: "Manage Students", enabled: true },
    { 
      section: "courses", 
      icon: canCreateCourses ? BookOpen : Lock, 
      label: "Manage Courses", 
      enabled: canCreateCourses,
      tooltip: !canCreateCourses ? "Add at least one Guide and one Student to unlock Courses." : null
    },
  ];

  const commItems = [
    { section: "messages", icon: MessageSquare, label: "Messages", enabled: true },
  ];

  const profileItems = [
    { section: "profile", icon: User, label: "My Profile", enabled: true },
    { section: "logout", icon: LogOut, label: "Logout", enabled: true, action: logout },
  ];

  const soonItems = [
    { section: "analytics", icon: BarChart2, label: "Analytics", enabled: false, badge: "Soon" },
    { section: "pricing", icon: CreditCard, label: "Pricing", enabled: false, badge: "Soon" },
  ];

  const renderNavGroup = (items, title = null) => (
    <div className="mb-6 px-3">
      {title && !sidebarCollapsed && (
        <h4 className="px-3 mb-2 text-xs font-black text-surface-400 uppercase tracking-widest leading-none">
          {title}
        </h4>
      )}
      {title && sidebarCollapsed && <div className="h-6" />}
      
      <div className="space-y-1">
        {items.map((item) => {
          const isActive = activeSection === item.section && item.enabled;
          const isDisabled = !item.enabled;
          const Icon = item.icon;
          
          return (
            <div key={item.section} className="relative group">
              <button
                onClick={() => {
                  if (item.action) item.action();
                  else if (item.enabled) setActiveSection(item.section);
                }}
                disabled={isDisabled}
                className={`
                  w-full flex items-center px-3 py-2.5 rounded-xl transition-all duration-200
                  ${isActive 
                    ? "bg-primary-50 text-primary-600 font-bold border-l-4 border-primary-600" 
                    : "text-surface-600 hover:bg-surface-100 hover:text-surface-900"}
                  ${isDisabled ? "opacity-50 cursor-not-allowed hover:bg-transparent" : "cursor-pointer"}
                  ${sidebarCollapsed ? "justify-center" : "justify-start"}
                `}
              >
                <div className="relative shrink-0">
                  <Icon size={20} className={`${isActive ? "text-primary-600" : "text-surface-400 group-hover:text-surface-600"}`} />
                  {item.section === 'messages' && totalUnread > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-4 h-4 px-1 flex items-center justify-center">
                      {totalUnread > 9 ? '9+' : totalUnread}
                    </span>
                  )}
                </div>
                
                {!sidebarCollapsed && (
                  <span className={`ml-3 text-sm truncate ${isActive ? "font-bold" : "font-medium"}`}>
                    {item.label}
                  </span>
                )}

                {!sidebarCollapsed && item.badge && (
                  <span className="ml-auto px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase bg-surface-100 text-surface-500 rounded-full">
                    {item.badge}
                  </span>
                )}
              </button>

              {/* Tooltip for collapsed or disabled items */}
              {(sidebarCollapsed || item.tooltip) && (
                <div className={`
                  absolute left-full ml-2 px-2 py-1 bg-surface-900 text-white text-xs font-medium rounded-md
                  opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity z-50 whitespace-nowrap
                  shadow-xl
                `}>
                  {item.tooltip || item.label}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <aside 
      className={`bg-white border-r border-surface-200 z-50 transition-all duration-300 flex flex-col shrink-0 overflow-y-auto`}
      style={{ width: sidebarCollapsed ? "72px" : "260px" }}
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center px-4 border-b border-surface-200 shrink-0">
        <div className={`flex items-center space-x-2 ${sidebarCollapsed ? 'justify-center w-full' : ''}`}>
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary-400 to-indigo-600 flex items-center justify-center shrink-0">
            <span className="text-white font-black text-sm">A</span>
          </div>
          {!sidebarCollapsed && (
            <div className="flex flex-col truncate ml-2">
              <span className="font-black text-lg text-surface-900 leading-none italic tracking-tight">ALMS</span>
              <span className="text-xs text-surface-500 font-semibold truncate leading-none mt-1">
                {user?.organisation_name || "Workspace"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Nav Elements */}
      <div className="flex-1 overflow-y-auto py-6 scrollbar-hide">
        {renderNavGroup(navItems, "Main")}
        {renderNavGroup(commItems, "Communication")}
        {renderNavGroup(profileItems, "Profile")}
        {renderNavGroup(soonItems, "Coming Soon")}
      </div>

      {/* Toggle Button */}
      <div className="p-4 border-t border-surface-200 shrink-0">
        <button
          onClick={toggleSidebar}
          className="w-full flex items-center justify-center p-2 rounded-xl text-surface-500 hover:bg-surface-100 hover:text-surface-900 transition-colors"
        >
          {sidebarCollapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          {!sidebarCollapsed && <span className="ml-2 text-sm font-semibold">Collapse</span>}
        </button>
      </div>
    </aside>
  );
}
