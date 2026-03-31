import React, { useEffect, useState } from "react";
import { format } from "date-fns";
import { useAuthStore } from "../../../store/authStore";
import { useAdminUIStore } from "../../../store/adminUIStore";
import { dashboardService } from "../../../services/dashboardService";
import { Users, GraduationCap, BookOpen, ArrowRight, CheckCircle2 } from "lucide-react";

export default function AdminWelcomeScreen() {
  const user = useAuthStore((s) => s.user);
  const setActiveSection = useAdminUIStore((s) => s.setActiveSection);
  const statsRefreshKey = useAdminUIStore((s) => s.statsRefreshKey);

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    dashboardService.getAdminStats()
      .then(res => {
        if (res.data?.success) setStats(res.data.data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [statsRefreshKey]);

  const greetingTime = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center min-h-[500px]">
        <div className="w-12 h-12 border-4 border-primary-200 border-t-primary-600 rounded-full animate-spin mb-4"></div>
        <p className="text-surface-500 font-medium animate-pulse">Loading dashboard...</p>
      </div>
    );
  }

  const { guide_count = 0, student_count = 0, course_count = 0 } = stats?.stats || {};
  const isNewOrg = guide_count === 0 && student_count === 0 && course_count === 0;

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-20">
      
      {/* Hero Greeting & Org Card — extra top padding + relaxed leading prevents italic/large text clipping under fixed header */}
      <div className="flex flex-col md:flex-row gap-6 items-start justify-between pt-1">
        <div className="min-w-0">
          <h1 className="text-3xl md:text-4xl font-black text-surface-900 tracking-tight italic leading-[1.2] py-1 [overflow-wrap:anywhere]">
            {greetingTime()}, {user?.full_name?.split(' ')[0] || "Admin"} <span className="text-yellow-400 not-italic inline-block" aria-hidden="true">👋</span>
          </h1>
          <p className="text-surface-500 mt-3 font-medium">Here's what's happening in your academy today.</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-surface-200 shadow-sm flex items-center space-x-6 shrink-0 w-full md:w-auto">
          <div className="w-12 h-12 bg-surface-100 rounded-xl flex flex-col items-center justify-center border border-surface-200">
            <span className="text-xs font-bold text-surface-500 uppercase">{format(new Date(), 'MMM')}</span>
            <span className="text-lg font-black text-surface-900 leading-none">{format(new Date(), 'dd')}</span>
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="font-bold text-surface-900">{stats?.organisation?.name || user?.organisation_name}</h3>
              <span className="px-2 py-0.5 bg-primary-50 text-primary-600 text-[10px] font-bold uppercase rounded-full">
                {stats?.organisation?.plan || "Free Plan"}
              </span>
            </div>
            <p className="text-xs text-surface-500 mt-1">
              Active since {stats?.organisation?.created_at ? format(new Date(stats.organisation.created_at), 'MMMM yyyy') : "now"}
            </p>
          </div>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          { icon: Users, label: "Total Guides", value: guide_count, color: "text-blue-600", bg: "bg-blue-50", border: "border-blue-100" },
          { icon: GraduationCap, label: "Total Students", value: student_count, color: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-100" },
          { icon: BookOpen, label: "Active Courses", value: course_count, color: "text-purple-600", bg: "bg-purple-50", border: "border-purple-100" },
        ].map((stat, i) => {
          const Icon = stat.icon;
          return (
            <div key={i} className="bg-white rounded-2xl p-6 border border-surface-200 shadow-sm flex items-center group hover:shadow-md transition-shadow">
              <div className={`w-14 h-14 rounded-2xl ${stat.bg} ${stat.color} flex items-center justify-center ${stat.border} border`}>
                <Icon size={24} />
              </div>
              <div className="ml-5">
                <p className="text-sm font-semibold text-surface-500 uppercase tracking-wider">{stat.label}</p>
                <p className="text-4xl font-black text-surface-900 mt-1">{stat.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Getting Started / Quick Actions */}
      <div className="bg-white rounded-3xl border border-surface-200 shadow-sm overflow-hidden">
        <div className="p-6 md:p-8 border-b border-surface-100">
          <h2 className="text-xl font-bold text-surface-900">
            {isNewOrg ? "Getting Started Checklist" : "Quick Actions"}
          </h2>
          <p className="text-surface-500 mt-1 text-sm">
            {isNewOrg 
              ? "Complete these steps to fully set up your organisation workspace."
              : "Jump directly to the most common managerial tasks."}
          </p>
        </div>

        <div className="divide-y divide-surface-100">
          {[
            { title: "Add your first Guide", desc: "Invite instructors to join your workspace.", done: guide_count > 0, action: "guides" },
            { title: "Add your first Student", desc: "Enrol students into the platform.", done: student_count > 0, action: "students" },
            { title: "Create your first Course", desc: "Requires at least 1 guide and 1 student.", done: course_count > 0, action: "courses", locked: student_count === 0 || guide_count === 0 },
            { title: "Upload course materials", desc: "Add PDFs, DOCs, and PPTs inside courses.", done: false, action: "courses", locked: course_count === 0 },
          ].map((item, i) => (
            <div key={i} className={`p-6 md:p-8 flex items-center justify-between transition-colors ${item.locked && !item.done ? 'opacity-50 bg-surface-50' : 'hover:bg-surface-50'}`}>
              <div className="flex items-center space-x-4">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${item.done ? 'bg-emerald-100 text-emerald-600' : 'bg-surface-100 text-surface-400'}`}>
                  {item.done ? <CheckCircle2 size={20} /> : <span className="text-sm font-bold">{i+1}</span>}
                </div>
                <div>
                  <h3 className={`font-bold ${item.done ? 'text-surface-600 line-through decoration-surface-300' : 'text-surface-900'}`}>{item.title}</h3>
                  <p className="text-sm text-surface-500">{item.desc}</p>
                </div>
              </div>
              
              <button 
                onClick={() => setActiveSection(item.action)}
                disabled={item.locked || item.done}
                className={`
                  flex items-center space-x-2 px-4 py-2 rounded-xl text-sm font-bold transition-all
                  ${item.done ? 'opacity-0 pointer-events-none' : ''}
                  ${item.locked 
                    ? 'bg-surface-200 text-surface-400 cursor-not-allowed' 
                    : 'bg-primary-50 text-primary-600 hover:bg-primary-600 hover:text-white'}
                `}
              >
                <span>{item.locked ? 'Locked' : 'Action'}</span>
                {!item.locked && <ArrowRight size={16} />}
              </button>
            </div>
          ))}
        </div>
      </div>

    </div>
  );
}
