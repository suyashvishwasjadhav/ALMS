import React, { useEffect, useState } from 'react';
import { BookOpen, Users, FileText, ClipboardList, Loader2, AlertCircle, ArrowRight } from 'lucide-react';
import { coursesService } from '../../../services/coursesService';
import { useAuthStore } from '../../../store/authStore';
import { useStudentUIStore } from '../../../store/studentUIStore';
import { format } from 'date-fns';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function StudentWelcomeScreen() {
  const user = useAuthStore(s => s.user);
  const { selectCourse, setActiveSection } = useStudentUIStore();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    coursesService.getMyCourses()
      .then(res => {
        const d = res.data?.data;
        setCourses(d?.courses || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleCourseClick = (course, section = 'materials') => {
    selectCourse(course.id, course.name);
    setActiveSection(section);
  };

  return (
    <div className="space-y-8">
      {/* Greeting */}
      <div>
        <h1 className="text-3xl font-black text-surface-900 italic leading-tight">
          {getGreeting()}, {user?.full_name?.split(' ')[0]} 👋
        </h1>
        <p className="text-surface-500 font-medium mt-1">Here's what's waiting for you today.</p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-4 max-w-lg">
        <div className="bg-white border border-surface-200 rounded-2xl p-4">
          <p className="text-xs font-bold text-surface-400 uppercase tracking-wider">Enrolled Courses</p>
          <p className="text-3xl font-black text-emerald-600 mt-1">{loading ? '—' : courses.length}</p>
        </div>
        <div className="bg-white border border-surface-200 rounded-2xl p-4">
          <p className="text-xs font-bold text-surface-400 uppercase tracking-wider">Pending Tasks</p>
          <p className="text-3xl font-black text-amber-500 mt-1">0</p>
        </div>
        <div className="bg-white border border-surface-200 rounded-2xl p-4">
          <p className="text-xs font-bold text-surface-400 uppercase tracking-wider">Upcoming Tests</p>
          <p className="text-3xl font-black text-primary-600 mt-1">0</p>
        </div>
      </div>

      {/* Enrolled courses */}
      <div>
        <h2 className="text-base font-black text-surface-700 italic mb-3">Your Enrolled Courses</h2>
        {loading ? (
          <div className="flex items-center gap-3 text-surface-400 py-8">
            <Loader2 size={20} className="animate-spin" /> Loading courses…
          </div>
        ) : courses.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-surface-100 flex items-center justify-center">
              <AlertCircle size={24} className="text-surface-400" />
            </div>
            <p className="font-bold text-surface-600">Not enrolled in any courses yet.</p>
            <p className="text-sm text-surface-400">Contact your administrator to get enrolled.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map(course => (
              <div key={course.id} className="bg-white border border-surface-200 rounded-2xl p-5 hover:shadow-md hover:border-emerald-300 transition-all">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center">
                    <BookOpen size={18} className="text-emerald-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-black text-surface-900 italic text-sm truncate">{course.name}</h3>
                    {course.created_at && (
                      <p className="text-xs text-surface-400">{format(new Date(course.created_at), 'MMM yyyy')}</p>
                    )}
                  </div>
                </div>

                {course.description && (
                  <p className="text-xs text-surface-500 line-clamp-2 mb-3">{course.description}</p>
                )}

                {/* Guide names */}
                {course.guides?.length > 0 && (
                  <div className="flex items-center gap-1.5 mb-3">
                    <Users size={12} className="text-surface-400" />
                    <p className="text-xs text-surface-500 truncate">
                      {course.guides.map(g => g.full_name).join(', ')}
                    </p>
                  </div>
                )}

                {/* Quick links */}
                <div className="flex flex-col gap-1.5">
                  {[
                    { label: 'View Materials', section: 'materials', icon: FileText },
                    { label: 'View Assignments', section: 'assignments', icon: ClipboardList },
                    { label: 'View Tests', section: 'tests', icon: FileText },
                  ].map(({ label, section, icon: Icon }) => (
                    <button
                      key={section}
                      onClick={() => handleCourseClick(course, section)}
                      className="flex items-center justify-between text-xs font-semibold text-emerald-700 hover:text-emerald-800 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
                    >
                      <span className="flex items-center gap-1.5"><Icon size={11} />{label}</span>
                      <ArrowRight size={11} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
