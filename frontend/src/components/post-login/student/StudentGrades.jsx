import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, GraduationCap, Loader2 } from 'lucide-react';
import { coursesService } from '../../../services/coursesService';
import { reportsService } from '../../../services/reportsService';

const GRADE_COL = {
  'A+': 'text-emerald-600',
  A: 'text-green-600',
  B: 'text-lime-600',
  C: 'text-yellow-600',
  D: 'text-orange-600',
  F: 'text-red-600',
};

export default function StudentGrades() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [open, setOpen] = useState({ a: true, t: true, d: true });

  useEffect(() => {
    coursesService.getMyCourses().then((r) => {
      const list = r.data?.data?.courses || r.data?.courses || [];
      setCourses(list);
      if (list.length) setCourseId(list[0].id);
    }).catch(() => {});
  }, []);

  const load = useCallback(() => {
    if (!courseId) return;
    setLoading(true);
    reportsService.getPerformance(courseId)
      .then((r) => {
        const d = r.data?.data;
        const results = d?.results || [];
        setData(results[0] || null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [courseId]);

  useEffect(() => { load(); }, [load]);

  if (loading && !data) {
    return (
      <div className="p-10 flex justify-center">
        <Loader2 className="animate-spin text-primary-500" size={32} />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-6 text-surface-500 text-sm">Select a course with enrollments to see grades.</div>
    );
  }

  const gClass = GRADE_COL[data.grade] || 'text-surface-800';

  const Section = ({ title, sectionKey, rows }) => (
    <div className="border border-surface-200 rounded-xl overflow-hidden bg-white">
      <button
        type="button"
        className="w-full flex items-center justify-between px-4 py-3 bg-surface-50 text-left font-medium text-surface-800"
        onClick={() => setOpen((o) => ({ ...o, [sectionKey]: !o[sectionKey] }))}
      >
        <span>{title}</span>
        {open[sectionKey] ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
      </button>
      {open[sectionKey] && (
        <div className="divide-y divide-surface-100">
          {(rows || []).length === 0 && (
            <p className="px-4 py-3 text-sm text-surface-400">No items yet.</p>
          )}
          {(rows || []).map((row, i) => (
            <div key={i} className="px-4 py-3 flex justify-between text-sm">
              <span className="text-surface-700">{row.title}</span>
              <span className="font-medium text-surface-900">
                {row.percentage == null || row.marks_hidden ? 'Hidden' : `${row.percentage}%`}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center">
          <GraduationCap className="text-emerald-600" size={24} />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-surface-900">My Grades</h2>
          <p className="text-sm text-surface-500">Overall performance in this course.</p>
        </div>
      </div>

      <select
        className="border border-surface-200 rounded-lg px-3 py-2 text-sm max-w-xs"
        value={courseId}
        onChange={(e) => setCourseId(e.target.value)}
      >
        {courses.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>

      <div className="bg-gradient-to-br from-primary-50 to-white border border-primary-100 rounded-2xl p-8 text-center shadow-sm">
        <p className="text-sm text-surface-500 mb-1">Overall grade</p>
        <p className={`text-6xl font-black ${gClass}`}>{data.grade}</p>
        <p className="text-2xl font-semibold text-surface-800 mt-2">{data.overall_percentage}%</p>
        <div className="mt-4 h-3 bg-surface-200 rounded-full overflow-hidden max-w-md mx-auto">
          <div
            className="h-full bg-primary-500 rounded-full transition-all"
            style={{ width: `${Math.min(100, data.overall_percentage)}%` }}
          />
        </div>
        <p className="text-xs text-surface-400 mt-3">{data.total_assessments} assessments counted</p>
      </div>

      <Section title="Assignments" sectionKey="a" rows={data.assignments} />
      <Section title="Tests" sectionKey="t" rows={data.tests} />
      <Section title="Diagrams" sectionKey="d" rows={data.diagrams} />
    </div>
  );
}
