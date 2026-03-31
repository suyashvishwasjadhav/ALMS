import React, { useEffect, useState } from 'react';
import { BookOpen, GraduationCap, Loader2, Calendar, LayoutGrid, List, Search } from 'lucide-react';
import { coursesService } from '../../../services/coursesService';
import { useGuideUIStore } from '../../../store/guideUIStore';
import { format } from 'date-fns';

export default function MyCourses() {
  const { selectCourse, setActiveSection } = useGuideUIStore();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' or 'list'

  useEffect(() => {
    coursesService.getMyCourses()
      .then(res => {
        const d = res.data?.data;
        setCourses(d?.courses || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const filtered = courses.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.description?.toLowerCase().includes(search.toLowerCase())
  );

  const handleCourseClick = (course) => {
    selectCourse(course.id, course.name);
    setActiveSection('assignments');
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
        <Loader2 size={32} className="animate-spin text-primary-500" />
        <p className="text-sm font-bold text-surface-400">Loading your courses...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-surface-900 italic">My Courses</h1>
          <p className="text-sm text-surface-500 mt-1">Manage and access all your assigned teaching materials and students.</p>
        </div>
        
        <div className="flex items-center gap-2 bg-white border border-surface-200 p-1 rounded-xl shadow-sm">
          <button 
            onClick={() => setViewMode('grid')}
            className={`p-2 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-primary-50 text-primary-600 shadow-inner' : 'text-surface-400 hover:bg-surface-50'}`}
          >
            <LayoutGrid size={18} />
          </button>
          <button 
            onClick={() => setViewMode('list')}
            className={`p-2 rounded-lg transition-all ${viewMode === 'list' ? 'bg-primary-50 text-primary-600 shadow-inner' : 'text-surface-400 hover:bg-surface-50'}`}
          >
            <List size={18} />
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative max-w-md">
        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
        <input 
          type="text"
          placeholder="Search by course name or description..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-3 bg-white border border-service-200 rounded-2xl text-sm font-medium focus:outline-none focus:ring-4 focus:ring-primary-500/10 focus:border-primary-500 transition-all shadow-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white border border-dashed border-surface-200 rounded-3xl gap-4 text-center">
          <div className="w-16 h-16 rounded-2xl bg-surface-50 flex items-center justify-center text-3xl">
            📚
          </div>
          <div className="space-y-1">
            <h3 className="font-black text-surface-700 italic">No courses found</h3>
            <p className="text-sm text-surface-400 max-w-xs mx-auto">
              {search ? "No courses match your search criteria." : "You haven't been assigned to any courses yet. Contact your admin."}
            </p>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map(course => (
            <div 
              key={course.id}
              onClick={() => handleCourseClick(course)}
              className="group relative bg-white border border-surface-200 rounded-3xl p-6 hover:shadow-xl hover:shadow-primary-600/5 hover:-translate-y-1 transition-all cursor-pointer overflow-hidden border-b-4 border-b-primary-500/20"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary-50 rounded-full -mr-16 -mt-16 group-hover:scale-150 transition-transform duration-500 opacity-50"></div>
              
              <div className="relative z-10 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-primary-600 text-white flex items-center justify-center shadow-lg shadow-primary-600/20">
                  <BookOpen size={24} />
                </div>
                
                <div>
                  <h3 className="text-lg font-black text-surface-900 italic line-clamp-1 group-hover:text-primary-600 transition-colors uppercase tracking-tight">{course.name}</h3>
                  <p className="text-sm text-surface-500 mt-2 line-clamp-2 leading-relaxed min-h-[40px] italic">
                    {course.description || "No description provided for this course."}
                  </p>
                </div>

                <div className="pt-4 flex items-center justify-between border-t border-surface-100">
                  <div className="flex items-center gap-2">
                    <div className="flex -space-x-2">
                      {[...Array(Math.min(3, course.student_count || 0))].map((_, i) => (
                        <div key={i} className="w-6 h-6 rounded-full bg-surface-200 border-2 border-white flex items-center justify-center text-[10px] font-bold text-surface-500">
                           {i + 1}
                        </div>
                      ))}
                    </div>
                    <span className="text-[11px] font-black text-emerald-600 uppercase tracking-tighter bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100">
                      {course.student_count || 0} enrolled
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-1 text-surface-400 text-[10px] font-black uppercase">
                    <Calendar size={12} />
                    {course.created_at ? format(new Date(course.created_at), 'MMM yyyy') : 'N/A'}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-surface-200 rounded-3xl overflow-hidden shadow-sm">
          <table className="w-full text-left">
            <thead className="bg-surface-50 border-b border-surface-200">
              <tr>
                <th className="px-6 py-4 text-xs font-black text-surface-400 uppercase tracking-[0.2em]">Course Name</th>
                <th className="px-6 py-4 text-xs font-black text-surface-400 uppercase tracking-[0.2em] hidden md:table-cell">Students</th>
                <th className="px-6 py-4 text-xs font-black text-surface-400 uppercase tracking-[0.2em] hidden lg:table-cell">Assigned On</th>
                <th className="px-6 py-4 text-xs font-black text-surface-400 uppercase tracking-[0.2em] text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-100">
              {filtered.map(course => (
                <tr 
                  key={course.id} 
                  onClick={() => handleCourseClick(course)}
                  className="group hover:bg-primary-50/30 transition-colors cursor-pointer"
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-primary-100 text-primary-600 flex items-center justify-center shrink-0 group-hover:bg-primary-600 group-hover:text-white transition-all">
                        <BookOpen size={20} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-black text-surface-900 group-hover:text-primary-600 transition-colors truncate italic uppercase tracking-tighter">{course.name}</p>
                        <p className="text-xs text-surface-400 truncate max-w-[200px] sm:max-w-xs">{course.description || "No description"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 hidden md:table-cell">
                    <div className="flex items-center gap-2">
                       <span className="text-xs font-black text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100">
                        {course.student_count || 0} students
                       </span>
                    </div>
                  </td>
                  <td className="px-6 py-4 hidden lg:table-cell">
                    <span className="text-xs font-bold text-surface-500">
                      {course.created_at ? format(new Date(course.created_at), 'MMM d, yyyy') : '—'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-surface-300 group-hover:bg-primary-600 group-hover:text-white transition-all">
                      <LayoutGrid size={16} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
