import React, { useEffect, useState } from 'react';
import { BookOpen, GraduationCap, Loader2, AlertCircle, ArrowRight } from 'lucide-react';
import { coursesService } from '../../../services/coursesService';
import { useAuthStore } from '../../../store/authStore';
import { useGuideUIStore } from '../../../store/guideUIStore';
import { format } from 'date-fns';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function GuideWelcomeScreen() {
  const user = useAuthStore(s => s.user);
  const { selectCourse, setActiveSection } = useGuideUIStore();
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

  const totalStudents = courses.reduce((sum, c) => sum + (c.student_count || 0), 0);

  const handleCourseClick = (course) => {
    selectCourse(course.id, course.name);
    setActiveSection('assignments');
  };

  return (
    <div className="space-y-8">
      {/* Greeting */}
      <div>
        <h1 className="text-3xl font-black text-surface-900 italic leading-tight">
          {getGreeting()}, {user?.full_name?.split(' ')[0]} 👋
        </h1>
        <p className="text-surface-500 font-medium mt-1">Here's your teaching overview.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 max-w-sm">
        <div className="bg-white border border-surface-200 rounded-2xl p-4">
          <p className="text-xs font-bold text-surface-400 uppercase tracking-wider">My Courses</p>
          <p className="text-3xl font-black text-primary-600 mt-1">{loading ? '—' : courses.length}</p>
        </div>
        <div className="bg-white border border-surface-200 rounded-2xl p-4">
          <p className="text-xs font-bold text-surface-400 uppercase tracking-wider">Total Students</p>
          <p className="text-3xl font-black text-emerald-600 mt-1">{loading ? '—' : totalStudents}</p>
        </div>
      </div>

      {/* Course cards */}
      <div>
        <h2 className="text-base font-black text-surface-700 italic mb-3">Your Assigned Courses</h2>
        {loading ? (
          <div className="flex items-center gap-3 text-surface-400 py-8">
            <Loader2 size={20} className="animate-spin" /> Loading courses…
          </div>
        ) : courses.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <div className="w-14 h-14 rounded-2xl bg-surface-100 flex items-center justify-center">
              <AlertCircle size={24} className="text-surface-400" />
            </div>
            <p className="font-bold text-surface-600">No courses assigned yet.</p>
            <p className="text-sm text-surface-400">Contact your administrator to get enrolled in a course.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map(course => (
              <div
                key={course.id}
                className="bg-white border border-surface-200 rounded-2xl p-5 hover:shadow-md hover:border-primary-300 transition-all cursor-pointer group"
                onClick={() => handleCourseClick(course)}
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center">
                    <BookOpen size={18} className="text-primary-600" />
                  </div>
                  <ArrowRight size={16} className="text-surface-300 group-hover:text-primary-500 mt-1 transition-colors" />
                </div>
                <h3 className="font-black text-surface-900 italic text-sm mb-2 line-clamp-2">{course.name}</h3>
                {course.description && (
                  <p className="text-xs text-surface-500 line-clamp-2 mb-3">{course.description}</p>
                )}
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">
                    <GraduationCap size={11} /> {course.student_count} students
                  </span>
                  {course.created_at && (
                    <span className="text-xs text-surface-400">{format(new Date(course.created_at), 'MMM yyyy')}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
