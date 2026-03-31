import React, { useState, useEffect, useCallback } from 'react';
import { Plus, BookOpen, Users, GraduationCap, Edit2, Trash2, Search, X, Calendar, ChevronRight, ChevronLeft, Check, Loader2, AlertCircle } from 'lucide-react';
import { coursesService } from '../../../services/coursesService';
import toast from 'react-hot-toast';
import { useAdminUIStore } from '../../../store/adminUIStore';
import { format } from 'date-fns';

/* ─── tiny helpers ─── */
const Avatar = ({ user, size = 'sm' }) => {
  const s = size === 'sm' ? 'w-7 h-7 text-xs' : 'w-9 h-9 text-sm';
  return user?.profile_photo_url ? (
    <img src={user.profile_photo_url} alt={user.full_name} className={`${s} rounded-full object-cover border border-surface-200`} />
  ) : (
    <div className={`${s} rounded-full bg-gradient-to-br from-primary-400 to-indigo-500 flex items-center justify-center text-white font-bold`}>
      {user?.full_name?.charAt(0) || '?'}
    </div>
  );
};

/* ─── Step indicator ─── */
const StepDot = ({ n, current, label }) => (
  <div className="flex flex-col items-center gap-1">
    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold border-2 transition-all ${
      n < current ? 'bg-primary-600 border-primary-600 text-white' :
      n === current ? 'border-primary-600 text-primary-600 bg-white' :
      'border-surface-300 text-surface-400 bg-white'
    }`}>
      {n < current ? <Check size={14} /> : n}
    </div>
    <span className={`text-xs font-semibold hidden sm:block ${n === current ? 'text-primary-600' : 'text-surface-400'}`}>{label}</span>
  </div>
);

/* ─── Member Selector (reused for guides + students) ─── */
function MemberSelector({ title, members, selected, onToggle }) {
  const [q, setQ] = useState('');
  const filtered = members.filter(m =>
    m.full_name?.toLowerCase().includes(q.toLowerCase()) ||
    m.email?.toLowerCase().includes(q.toLowerCase())
  );
  const selectedSet = new Set(selected.map(String));

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder={`Search ${title.toLowerCase()}…`}
            className="w-full pl-8 pr-3 py-2 text-sm border border-surface-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <span className="text-xs text-surface-500 font-semibold whitespace-nowrap">{selected.length} selected</span>
      </div>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map(id => {
            const m = members.find(x => String(x.id) === String(id));
            if (!m) return null;
            return (
              <span key={id} className="flex items-center gap-1 px-2 py-1 bg-primary-100 text-primary-700 rounded-full text-xs font-semibold">
                {m.full_name}
                <button onClick={() => onToggle(m)} className="hover:text-red-500"><X size={10} /></button>
              </span>
            );
          })}
        </div>
      )}
      <div className="max-h-52 overflow-y-auto border border-surface-200 rounded-xl divide-y divide-surface-100">
        {filtered.length === 0 ? (
          <p className="text-center text-surface-400 text-sm py-6">No {title.toLowerCase()} found.</p>
        ) : filtered.map(m => {
          const sel = selectedSet.has(String(m.id));
          return (
            <label key={m.id} className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-surface-50 transition-colors ${sel ? 'bg-primary-50' : ''}`}>
              <input type="checkbox" checked={sel} onChange={() => onToggle(m)} className="accent-primary-600" />
              <Avatar user={m} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-surface-900 truncate">{m.full_name}</p>
                <p className="text-xs text-surface-500 truncate">{m.email}</p>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}

/* ─── Create / Edit Modal ─── */
function CourseFormModal({ onClose, onSuccess, editCourse = null, availableMembers }) {
  const isEdit = !!editCourse;
  const [step, setStep] = useState(1);
  const [name, setName] = useState(editCourse?.name || '');
  const [desc, setDesc] = useState(editCourse?.description || '');
  const [selGuides, setSelGuides] = useState(editCourse?.guides?.map(g => String(g.id)) || []);
  const [selStudents, setSelStudents] = useState(editCourse?.students?.map(s => String(s.id)) || []);
  const [saving, setSaving] = useState(false);

  const totalSteps = 4;

  const toggleGuide = (m) => setSelGuides(prev =>
    prev.includes(String(m.id)) ? prev.filter(id => id !== String(m.id)) : [...prev, String(m.id)]
  );
  const toggleStudent = (m) => setSelStudents(prev =>
    prev.includes(String(m.id)) ? prev.filter(id => id !== String(m.id)) : [...prev, String(m.id)]
  );

  const canNext = () => {
    if (step === 1) return name.trim().length > 0;
    if (step === 2) return selGuides.length > 0;
    if (step === 3) return selStudents.length > 0;
    return true;
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: desc.trim(),
        guide_ids: selGuides,
        student_ids: selStudents,
      };
      if (isEdit) {
        await coursesService.updateCourse(editCourse.id, payload);
        toast.success('Course updated!');
      } else {
        await coursesService.createCourse(payload);
        toast.success('Course created!');
      }
      onSuccess();
      onClose();
    } catch (err) {
      const msg = err?.response?.data?.error || err?.response?.data?.message || 'Failed to save course.';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const stepLabels = ['Details', 'Guides', 'Students', 'Confirm'];

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-100">
          <h2 className="text-lg font-black text-surface-900 italic">{isEdit ? 'Edit Course' : 'Create Course'}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-100 text-surface-400"><X size={18} /></button>
        </div>

        {/* Step indicator */}
        <div className="px-6 pt-5 pb-2 flex items-center justify-between relative">
          <div className="absolute inset-x-10 top-9 h-0.5 bg-surface-200 -z-0" />
          {stepLabels.map((lbl, i) => (
            <StepDot key={i} n={i + 1} current={step} label={lbl} />
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {step === 1 && (
            <>
              <div>
                <label className="block text-xs font-bold text-surface-500 uppercase tracking-wider mb-1">Course Name *</label>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Advanced Mathematics"
                  className="w-full px-4 py-3 border border-surface-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-surface-500 uppercase tracking-wider mb-1">Description (optional)</label>
                <textarea
                  value={desc}
                  onChange={e => setDesc(e.target.value)}
                  rows={4}
                  placeholder="Brief description of the course…"
                  className="w-full px-4 py-3 border border-surface-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                />
              </div>
            </>
          )}
          {step === 2 && (
            <MemberSelector
              title="Guides"
              members={availableMembers.guides || []}
              selected={selGuides}
              onToggle={toggleGuide}
            />
          )}
          {step === 3 && (
            <MemberSelector
              title="Students"
              members={availableMembers.students || []}
              selected={selStudents}
              onToggle={toggleStudent}
            />
          )}
          {step === 4 && (
            <div className="space-y-4">
              <div className="bg-surface-50 rounded-xl p-4 space-y-3">
                <div>
                  <p className="text-xs font-bold text-surface-500 uppercase tracking-wider">Course</p>
                  <p className="text-base font-black text-surface-900 italic">{name}</p>
                  {desc && <p className="text-sm text-surface-500 mt-1">{desc}</p>}
                </div>
                <div className="flex gap-6">
                  <div>
                    <p className="text-xs font-bold text-surface-500 uppercase tracking-wider">Guides</p>
                    <p className="text-2xl font-black text-primary-600">{selGuides.length}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-surface-500 uppercase tracking-wider">Students</p>
                    <p className="text-2xl font-black text-emerald-600">{selStudents.length}</p>
                  </div>
                </div>
              </div>
              <p className="text-xs text-surface-400 text-center">Confirm to {isEdit ? 'update' : 'create'} this course.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-surface-100 flex items-center justify-between">
          <button
            onClick={() => step > 1 ? setStep(s => s - 1) : onClose()}
            className="flex items-center gap-1 px-4 py-2 text-sm font-semibold text-surface-600 hover:bg-surface-100 rounded-xl transition-colors"
          >
            <ChevronLeft size={16} />{step > 1 ? 'Back' : 'Cancel'}
          </button>
          {step < totalSteps ? (
            <button
              onClick={() => setStep(s => s + 1)}
              disabled={!canNext()}
              className="flex items-center gap-1 px-5 py-2 text-sm font-bold bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Next <ChevronRight size={16} />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2 text-sm font-bold bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-60 transition-colors"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              {isEdit ? 'Update Course' : 'Create Course'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── Delete Confirm Modal ─── */
function DeleteCourseModal({ course, onClose, onSuccess }) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await coursesService.deleteCourse(course.id);
      toast.success(`"${course.name}" deleted.`);
      onSuccess();
      onClose();
    } catch {
      toast.error('Failed to delete course.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center">
            <AlertCircle size={20} className="text-red-600" />
          </div>
          <h2 className="text-base font-black text-surface-900">Delete Course?</h2>
        </div>
        <p className="text-sm text-surface-600">
          This will archive <span className="font-bold">"{course.name}"</span>. Existing assignments, materials, and tests are retained for record purposes.
        </p>
        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-surface-200 text-sm font-semibold text-surface-700 hover:bg-surface-50">
            Cancel
          </button>
          <button onClick={handleDelete} disabled={deleting} className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-60 flex items-center justify-center gap-2">
            {deleting && <Loader2 size={14} className="animate-spin" />}
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Course Card ─── */
function CourseCard({ course, onEdit, onDelete }) {
  const truncDesc = course.description
    ? course.description.length > 80 ? course.description.slice(0, 80) + '…' : course.description
    : null;

  return (
    <div className="bg-white border border-surface-200 rounded-2xl p-5 hover:shadow-md transition-shadow flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-black text-surface-900 italic truncate">{course.name}</h3>
          {truncDesc && <p className="text-sm text-surface-500 mt-1 line-clamp-2">{truncDesc}</p>}
        </div>
        <div className="flex gap-2 shrink-0">
          <button onClick={() => onEdit(course)} className="p-2 rounded-xl border border-surface-200 hover:bg-primary-50 hover:text-primary-600 hover:border-primary-200 transition-colors text-surface-400">
            <Edit2 size={14} />
          </button>
          <button onClick={() => onDelete(course)} className="p-2 rounded-xl border border-surface-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200 transition-colors text-surface-400">
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-primary-50 text-primary-700 rounded-full text-xs font-bold">
          <Users size={12} />
          {course.guide_count} {course.guide_count === 1 ? 'Guide' : 'Guides'}
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-full text-xs font-bold">
          <GraduationCap size={12} />
          {course.student_count} {course.student_count === 1 ? 'Student' : 'Students'}
        </div>
      </div>

      {course.guides?.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="flex -space-x-2">
            {course.guides.slice(0, 4).map(g => <Avatar key={g.id} user={g} />)}
            {course.guides.length > 4 && (
              <div className="w-7 h-7 rounded-full bg-surface-200 border-2 border-white flex items-center justify-center text-xs font-bold text-surface-500">
                +{course.guides.length - 4}
              </div>
            )}
          </div>
          <span className="text-xs text-surface-400 font-medium">assigned guides</span>
        </div>
      )}

      <div className="flex items-center gap-1.5 text-xs text-surface-400 mt-auto pt-1 border-t border-surface-100">
        <Calendar size={11} />
        Created {course.created_at ? format(new Date(course.created_at), 'MMM d, yyyy') : '—'}
      </div>
    </div>
  );
}

/* ─── Main ManageCourses ─── */
export default function ManageCourses() {
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [availableMembers, setAvailableMembers] = useState({ guides: [], students: [] });
  const [showCreate, setShowCreate] = useState(false);
  const [editCourse, setEditCourse] = useState(null);
  const [deleteCourse, setDeleteCourse] = useState(null);
  const triggerStatsRefresh = useAdminUIStore(s => s.triggerStatsRefresh);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await coursesService.listCourses({ search });
      const d = res.data?.data;
      setCourses(d?.results || d?.courses || []);
    } catch {
      toast.error('Failed to load courses.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { load(); }, [load]);

  const openCreate = async () => {
    try {
      const res = await coursesService.getAvailableMembers();
      setAvailableMembers(res.data?.data || { guides: [], students: [] });
      setShowCreate(true);
    } catch (err) {
      const msg = err?.response?.data?.error || 'Cannot create course. Make sure you have at least one Guide and one Student.';
      toast.error(msg);
    }
  };

  const openEdit = async (course) => {
    try {
      const res = await coursesService.getAvailableMembers();
      setAvailableMembers(res.data?.data || { guides: [], students: [] });
      setEditCourse(course);
    } catch {
      toast.error('Failed to load members.');
    }
  };

  const onSuccess = () => {
    load();
    triggerStatsRefresh();
  };

  const filtered = courses.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-surface-900 italic">Manage Courses</h1>
          <p className="text-sm text-surface-500 mt-0.5">Create and manage courses, assign guides, enrol students.</p>
        </div>
        <button
          onClick={openCreate}
          className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white font-bold rounded-xl hover:bg-primary-700 transition-colors text-sm shrink-0"
        >
          <Plus size={16} /> New Course
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search courses…"
          className="w-full pl-10 pr-4 py-2.5 text-sm border border-surface-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
        />
      </div>

      {/* Course grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={32} className="animate-spin text-primary-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <div className="w-16 h-16 rounded-2xl bg-primary-50 flex items-center justify-center">
            <BookOpen size={28} className="text-primary-400" />
          </div>
          <div>
            <p className="font-black text-surface-700 italic text-lg">No courses yet.</p>
            <p className="text-sm text-surface-400 mt-1">Create your first course to get started.</p>
          </div>
          <button onClick={openCreate} className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white font-bold rounded-xl hover:bg-primary-700 text-sm">
            <Plus size={14} /> Create First Course
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(c => (
            <CourseCard
              key={c.id}
              course={c}
              onEdit={openEdit}
              onDelete={setDeleteCourse}
            />
          ))}
        </div>
      )}

      {/* Modals */}
      {(showCreate || editCourse) && (
        <CourseFormModal
          editCourse={editCourse}
          availableMembers={availableMembers}
          onClose={() => { setShowCreate(false); setEditCourse(null); }}
          onSuccess={onSuccess}
        />
      )}
      {deleteCourse && (
        <DeleteCourseModal
          course={deleteCourse}
          onClose={() => setDeleteCourse(null)}
          onSuccess={onSuccess}
        />
      )}
    </div>
  );
}
