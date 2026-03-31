import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { assignmentService } from '../../../services/assignmentService';
import { coursesService } from '../../../services/coursesService';

const DEFAULT_MATRIX = { Relevance: 50, Grammar: 10, Size: 30, Uniqueness: 10 };
const AI_MODELS = [
  { value: 'groq',     label: 'Groq — Llama 3.3-70B (fastest)' },
  { value: 'stepfun',  label: 'StepFun Step 3.5 Flash (reasoning)' },
  { value: 'nemotron', label: 'NVIDIA Nemotron 3 Super 120B' },
  { value: 'qwen3',    label: 'Qwen 3.6 Plus (1M context)' },
];

const STATUS_BADGE = {
  pending: 'bg-yellow-100 text-yellow-700',
  processing: 'bg-blue-100 text-blue-700',
  evaluated: 'bg-green-100 text-green-700',
  flagged: 'bg-red-100 text-red-700',
  error: 'bg-gray-100 text-gray-700',
};

export default function ManageAssignments() {
  const [tab, setTab] = useState('list');
  const [courses, setCourses] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [submissionsMap, setSubmissionsMap] = useState({});
  const [expandedAssignment, setExpandedAssignment] = useState(null);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [detailModal, setDetailModal] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [overrideModal, setOverrideModal] = useState(null);
  const [overrideScore, setOverrideScore] = useState('');
  const [overrideNote, setOverrideNote] = useState('');

  // Create form state
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    title: '',
    course_id: '',
    deadline: '',
    ai_model: 'groq',
    evaluation_matrix: { ...DEFAULT_MATRIX },
    questions: [{ question_number: 1, question_text: '', marks: 10 }],
  });
  const [matrixRows, setMatrixRows] = useState(
    Object.entries(DEFAULT_MATRIX).map(([k, v]) => ({ param: k, weight: v }))
  );
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    coursesService.getMyCourses().then(r => {
      const list = r.data?.data?.courses || r.data?.courses || [];
      setCourses(list);
      if (list.length > 0) setSelectedCourseId(list[0].id);
    }).catch(() => {});
  }, []);

  const loadAssignments = useCallback(() => {
    if (!selectedCourseId) return;
    setLoadingAssignments(true);
    assignmentService.listAssignments(selectedCourseId)
      .then(r => setAssignments(r.data?.data?.assignments || []))
      .catch(() => toast.error('Failed to load assignments.'))
      .finally(() => setLoadingAssignments(false));
  }, [selectedCourseId]);

  useEffect(() => { loadAssignments(); }, [loadAssignments]);

  const loadSubmissions = async (assignmentId) => {
    if (expandedAssignment === assignmentId) {
      setExpandedAssignment(null);
      return;
    }
    setExpandedAssignment(assignmentId);
    if (submissionsMap[assignmentId]) return;
    setLoadingSubmissions(true);
    try {
      const r = await assignmentService.getAllSubmissions(assignmentId);
      const d = r.data?.data || {};
      setSubmissionsMap(prev => ({ ...prev, [assignmentId]: d.results || [] }));
    } catch {
      toast.error('Failed to load submissions.');
    } finally {
      setLoadingSubmissions(false);
    }
  };

  const handleToggleMarks = async (assignmentId) => {
    try {
      const r = await assignmentService.toggleMarksVisibility(assignmentId);
      const visible = r.data?.data?.marks_visible;
      setAssignments(prev => prev.map(a =>
        a.id === assignmentId ? { ...a, marks_visible: visible } : a
      ));
      toast.success(visible ? 'Marks now visible to students.' : 'Marks hidden from students.');
    } catch {
      toast.error('Failed to toggle marks visibility.');
    }
  };

  const handleRetry = async (submissionId) => {
    try {
      await assignmentService.retryEvaluation(submissionId);
      toast.success('Re-evaluation started.');
    } catch {
      toast.error('Could not retry evaluation.');
    }
  };

  const handleOverride = async () => {
    if (!overrideScore && overrideScore !== 0) return;
    try {
      await assignmentService.overrideScore(overrideModal.id, Number(overrideScore), overrideNote);
      toast.success('Score overridden.');
      setOverrideModal(null);
      setOverrideScore('');
      setOverrideNote('');
      setSubmissionsMap({});
    } catch {
      toast.error('Override failed.');
    }
  };

  // Matrix helpers
  const matrixTotal = matrixRows.reduce((s, r) => s + (Number(r.weight) || 0), 0);
  const matrixValid = matrixTotal === 100;

  const syncMatrix = (rows) => {
    setMatrixRows(rows);
    const obj = {};
    rows.forEach(r => { if (r.param.trim()) obj[r.param.trim()] = Number(r.weight) || 0; });
    setForm(f => ({ ...f, evaluation_matrix: obj }));
  };

  const addMatrixRow = () => syncMatrix([...matrixRows, { param: '', weight: 0 }]);
  const removeMatrixRow = (i) => syncMatrix(matrixRows.filter((_, idx) => idx !== i));
  const updateMatrixRow = (i, field, val) => {
    const rows = matrixRows.map((r, idx) => idx === i ? { ...r, [field]: val } : r);
    syncMatrix(rows);
  };

  const addQuestion = () => setForm(f => ({
    ...f,
    questions: [...f.questions, { question_number: f.questions.length + 1, question_text: '', marks: 10 }],
  }));
  const removeQuestion = (i) => setForm(f => ({
    ...f,
    questions: f.questions.filter((_, idx) => idx !== i).map((q, idx) => ({ ...q, question_number: idx + 1 })),
  }));
  const updateQuestion = (i, field, val) => setForm(f => ({
    ...f,
    questions: f.questions.map((q, idx) => idx === i ? { ...q, [field]: val } : q),
  }));

  const handleCreate = async () => {
    if (!matrixValid) { toast.error('Evaluation matrix must sum to 100%.'); return; }
    if (!form.questions.length) { toast.error('Add at least one question.'); return; }
    setCreating(true);
    try {
      await assignmentService.createAssignment({
        ...form,
        course_id: form.course_id || selectedCourseId,
        questions: form.questions.map((q, i) => ({ ...q, question_number: i + 1 })),
      });
      toast.success('Assignment created!');
      setTab('list');
      setStep(1);
      setForm({
        title: '', course_id: '', deadline: '', ai_model: 'groq',
        evaluation_matrix: { ...DEFAULT_MATRIX },
        questions: [{ question_number: 1, question_text: '', marks: 10 }],
      });
      setMatrixRows(Object.entries(DEFAULT_MATRIX).map(([k, v]) => ({ param: k, weight: v })));
      loadAssignments();
    } catch (e) {
      const msg = e.response?.data?.message || e.response?.data?.error || 'Failed to create assignment.';
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-surface-900">Manage Assignments</h1>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('list')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === 'list' ? 'bg-primary-600 text-white' : 'bg-surface-100 text-surface-700'}`}
          >View Assignments</button>
          <button
            onClick={() => setTab('create')}
            className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1 ${tab === 'create' ? 'bg-primary-600 text-white' : 'bg-surface-100 text-surface-700'}`}
          ><Plus size={15} />Add Assignment</button>
        </div>
      </div>

      {/* Course selector */}
      {tab === 'list' && (
        <div className="mb-4 flex items-center gap-3">
          <label className="text-sm font-medium text-surface-700">Course:</label>
          <select
            className="border border-surface-200 rounded-lg px-3 py-1.5 text-sm"
            value={selectedCourseId}
            onChange={e => setSelectedCourseId(e.target.value)}
          >
            {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button onClick={loadAssignments} className="text-primary-600 hover:text-primary-700">
            <RefreshCw size={16} />
          </button>
        </div>
      )}

      {/* --- LIST TAB --- */}
      {tab === 'list' && (
        <div>
          {loadingAssignments ? (
            <div className="flex justify-center py-12"><Loader2 className="animate-spin text-primary-600" size={28} /></div>
          ) : assignments.length === 0 ? (
            <div className="text-center py-16 text-surface-400">No assignments yet. Click "Add Assignment" to create one.</div>
          ) : (
            <div className="space-y-3">
              {assignments.map(a => {
                const isPast = new Date(a.deadline) < new Date();
                return (
                  <div key={a.id} className="bg-white border border-surface-200 rounded-xl overflow-hidden">
                    <div className="flex items-center justify-between px-5 py-4">
                      <div>
                        <h3 className="font-semibold text-surface-900">{a.title}</h3>
                        <p className="text-sm text-surface-500 mt-0.5">
                          {a.course_name} &bull;{' '}
                          <span className={isPast ? 'text-red-500' : 'text-surface-500'}>
                            Deadline: {new Date(a.deadline).toLocaleString()}
                          </span>
                          {' '}&bull; {a.submission_count} submission{a.submission_count !== 1 ? 's' : ''}
                          {' '}&bull; {a.total_marks} marks
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleToggleMarks(a.id)}
                          title={a.marks_visible ? 'Hide marks from students' : 'Show marks to students'}
                          className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border ${a.marks_visible ? 'border-green-300 text-green-700 bg-green-50' : 'border-surface-300 text-surface-600 bg-surface-50'}`}
                        >
                          {a.marks_visible ? <Eye size={13} /> : <EyeOff size={13} />}
                          {a.marks_visible ? 'Marks visible' : 'Marks hidden'}
                        </button>
                        <button
                          onClick={() => loadSubmissions(a.id)}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary-50 text-primary-700 border border-primary-200"
                        >
                          {expandedAssignment === a.id ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          Submissions
                        </button>
                      </div>
                    </div>

                    {expandedAssignment === a.id && (
                      <div className="border-t border-surface-100 px-5 py-4 bg-surface-50">
                        {loadingSubmissions && !submissionsMap[a.id] ? (
                          <div className="flex justify-center py-4"><Loader2 className="animate-spin" size={20} /></div>
                        ) : !submissionsMap[a.id]?.length ? (
                          <p className="text-surface-400 text-sm">No submissions yet.</p>
                        ) : (
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-left text-surface-500 border-b border-surface-200">
                                <th className="pb-2">Student</th>
                                <th className="pb-2">Status</th>
                                <th className="pb-2">AI Score</th>
                                <th className="pb-2">Effective Score</th>
                                <th className="pb-2">Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {submissionsMap[a.id].map(sub => (
                                <tr key={sub.id} className="border-b border-surface-100 last:border-0">
                                  <td className="py-2.5">
                                    <div className="font-medium">{sub.student_name}</div>
                                    <div className="text-surface-400 text-xs">{sub.student_email}</div>
                                  </td>
                                  <td className="py-2.5">
                                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_BADGE[sub.status] || 'bg-gray-100 text-gray-600'}`}>
                                      {sub.status}
                                      {sub.is_plagiarised && <Flag size={10} className="inline ml-1" />}
                                    </span>
                                  </td>
                                  <td className="py-2.5">{sub.total_score ?? '—'}</td>
                                  <td className="py-2.5">{sub.effective_score ?? '—'}</td>
                                  <td className="py-2.5">
                                    <div className="flex gap-1">
                                      <button
                                        onClick={() => setDetailModal(sub)}
                                        className="px-2 py-1 rounded text-xs bg-primary-50 text-primary-700 border border-primary-200"
                                      >Detail</button>
                                      <button
                                        onClick={() => { setOverrideModal(sub); setOverrideScore(sub.effective_score ?? ''); }}
                                        className="px-2 py-1 rounded text-xs bg-surface-100 text-surface-700 border border-surface-200"
                                      >Override</button>
                                      {sub.status === 'error' && (
                                        <button
                                          onClick={() => handleRetry(sub.id)}
                                          className="px-2 py-1 rounded text-xs bg-yellow-50 text-yellow-700 border border-yellow-200"
                                        ><RefreshCw size={11} /></button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* --- CREATE TAB --- */}
      {tab === 'create' && (
        <div className="bg-white border border-surface-200 rounded-xl p-6">
          {/* Step indicators */}
          <div className="flex items-center gap-2 mb-8">
            {[1, 2, 3, 4].map(s => (
              <React.Fragment key={s}>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold cursor-pointer ${step >= s ? 'bg-primary-600 text-white' : 'bg-surface-100 text-surface-400'}`}
                  onClick={() => step > s && setStep(s)}
                >{s}</div>
                {s < 4 && <div className={`flex-1 h-0.5 ${step > s ? 'bg-primary-600' : 'bg-surface-200'}`} />}
              </React.Fragment>
            ))}
          </div>
          <div className="text-sm text-surface-500 mb-6">
            {['Basic Info', 'Evaluation Matrix', 'Questions', 'Review & Submit'][step - 1]}
          </div>

          {/* Step 1 */}
          {step === 1 && (
            <div className="space-y-4 max-w-lg">
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1">Title *</label>
                <input
                  className="w-full border border-surface-200 rounded-lg px-3 py-2 text-sm"
                  value={form.title}
                  onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Unit 3 Assignment"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1">Course *</label>
                <select
                  className="w-full border border-surface-200 rounded-lg px-3 py-2 text-sm"
                  value={form.course_id || selectedCourseId}
                  onChange={e => setForm(f => ({ ...f, course_id: e.target.value }))}
                >
                  {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1">Deadline *</label>
                <input
                  type="datetime-local"
                  className="w-full border border-surface-200 rounded-lg px-3 py-2 text-sm"
                  value={form.deadline}
                  onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1">AI Evaluation Model</label>
                <select
                  className="w-full border border-surface-200 rounded-lg px-3 py-2 text-sm"
                  value={form.ai_model}
                  onChange={e => setForm(f => ({ ...f, ai_model: e.target.value }))}
                >
                  {AI_MODELS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </div>
              <button
                onClick={() => { if (!form.title || !form.deadline) { toast.error('Title and deadline are required.'); return; } setStep(2); }}
                className="mt-2 px-5 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium"
              >Next →</button>
            </div>
          )}

          {/* Step 2: Evaluation Matrix */}
          {step === 2 && (
            <div className="max-w-lg">
              <p className="text-sm text-surface-500 mb-3">Define evaluation criteria. Weights must sum to <strong>100%</strong>.</p>
              <div className="space-y-2 mb-3">
                {matrixRows.map((row, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      className="flex-1 border border-surface-200 rounded-lg px-3 py-2 text-sm"
                      placeholder="Parameter name"
                      value={row.param}
                      onChange={e => updateMatrixRow(i, 'param', e.target.value)}
                    />
                    <input
                      type="number"
                      min="1" max="100"
                      className="w-20 border border-surface-200 rounded-lg px-3 py-2 text-sm text-center"
                      value={row.weight}
                      onChange={e => updateMatrixRow(i, 'weight', e.target.value)}
                    />
                    <span className="text-surface-400 text-sm">%</span>
                    <button onClick={() => removeMatrixRow(i)} className="text-red-400 hover:text-red-600">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
              <div className={`text-sm font-semibold mb-3 ${matrixValid ? 'text-green-600' : 'text-red-500'}`}>
                Total: {matrixTotal}% {matrixValid ? '✓' : '(must equal 100%)'}
              </div>
              <button onClick={addMatrixRow} className="text-primary-600 text-sm flex items-center gap-1 mb-4">
                <Plus size={14} /> Add parameter
              </button>
              <div className="flex gap-2">
                <button onClick={() => setStep(1)} className="px-4 py-2 border border-surface-200 rounded-lg text-sm">← Back</button>
                <button
                  onClick={() => { if (!matrixValid) { toast.error('Weights must sum to 100.'); return; } setStep(3); }}
                  className="px-5 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium"
                >Next →</button>
              </div>
            </div>
          )}

          {/* Step 3: Questions */}
          {step === 3 && (
            <div className="max-w-xl">
              <div className="space-y-4 mb-4">
                {form.questions.map((q, i) => (
                  <div key={i} className="border border-surface-200 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-sm text-surface-700">Question {i + 1}</span>
                      {form.questions.length > 1 && (
                        <button onClick={() => removeQuestion(i)} className="text-red-400 hover:text-red-600">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={3}
                      className="w-full border border-surface-200 rounded-lg px-3 py-2 text-sm resize-none mb-2"
                      placeholder="Question text…"
                      value={q.question_text}
                      onChange={e => updateQuestion(i, 'question_text', e.target.value)}
                    />
                    <div className="flex items-center gap-2">
                      <label className="text-sm text-surface-600">Marks:</label>
                      <input
                        type="number" min="1"
                        className="w-20 border border-surface-200 rounded-lg px-3 py-1.5 text-sm text-center"
                        value={q.marks}
                        onChange={e => updateQuestion(i, 'marks', Number(e.target.value))}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <button onClick={addQuestion} className="text-primary-600 text-sm flex items-center gap-1 mb-4">
                <Plus size={14} /> Add question
              </button>
              <div className="flex gap-2">
                <button onClick={() => setStep(2)} className="px-4 py-2 border border-surface-200 rounded-lg text-sm">← Back</button>
                <button
                  onClick={() => { if (form.questions.some(q => !q.question_text.trim())) { toast.error('All questions need text.'); return; } setStep(4); }}
                  className="px-5 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium"
                >Review →</button>
              </div>
            </div>
          )}

          {/* Step 4: Review */}
          {step === 4 && (
            <div className="max-w-xl">
              <div className="bg-surface-50 rounded-xl p-5 mb-5 space-y-3 text-sm">
                <div><span className="font-medium">Title:</span> {form.title}</div>
                <div><span className="font-medium">Deadline:</span> {new Date(form.deadline).toLocaleString()}</div>
                <div><span className="font-medium">AI Model:</span> {AI_MODELS.find(m => m.value === form.ai_model)?.label}</div>
                <div>
                  <span className="font-medium">Evaluation Matrix:</span>
                  <div className="mt-1 space-y-1">
                    {matrixRows.map((r, i) => (
                      <div key={i} className="flex gap-2 text-surface-600">
                        <span>{r.param}:</span><span>{r.weight}%</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="font-medium">{form.questions.length} Question{form.questions.length !== 1 ? 's' : ''}</span>
                  <span className="text-surface-500 ml-1">
                    ({form.questions.reduce((s, q) => s + q.marks, 0)} total marks)
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setStep(3)} className="px-4 py-2 border border-surface-200 rounded-lg text-sm">← Back</button>
                <button
                  onClick={handleCreate}
                  disabled={creating}
                  className="px-5 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-60"
                >
                  {creating && <Loader2 size={14} className="animate-spin" />}
                  Create Assignment
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Submission Detail Modal */}
      {detailModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h2 className="font-semibold text-surface-900">Submission — {detailModal.student_name}</h2>
              <button onClick={() => setDetailModal(null)}><X size={18} /></button>
            </div>
            <div className="p-6 space-y-5">
              <div className="flex gap-4 text-sm">
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${STATUS_BADGE[detailModal.status] || ''}`}>{detailModal.status}</span>
                {detailModal.is_plagiarised && (
                  <span className="flex items-center gap-1 text-red-600 text-xs font-medium">
                    <AlertTriangle size={12} /> Plagiarism flagged
                  </span>
                )}
                <span className="text-surface-500">AI Score: {detailModal.total_score ?? '—'}</span>
                <span className="text-surface-500">Effective: {detailModal.effective_score ?? '—'}</span>
              </div>

              {detailModal.evaluations?.map(ev => (
                <div key={ev.id} className="border border-surface-200 rounded-xl p-4">
                  <h4 className="font-medium text-sm mb-2">Q{ev.question_number}: {ev.question_text}</h4>
                  <div className="flex gap-4 text-sm mb-3">
                    <span>Score: <strong>{ev.score}</strong>/{ev.max_marks}</span>
                  </div>
                  {ev.score_breakdown && Object.keys(ev.score_breakdown).length > 0 && (
                    <div className="mb-3">
                      <p className="text-xs font-medium text-surface-500 mb-1">Score breakdown</p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(ev.score_breakdown).map(([k, v]) => (
                          <span key={k} className="bg-surface-100 text-surface-700 text-xs px-2 py-1 rounded">{k}: {v}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {ev.covered_points?.length > 0 && (
                    <div className="mb-2">
                      <p className="text-xs font-medium text-green-600 mb-1">Covered</p>
                      <ul className="space-y-0.5">
                        {ev.covered_points.map((p, i) => <li key={i} className="text-xs text-surface-700 flex gap-1"><span className="text-green-500">✓</span>{p}</li>)}
                      </ul>
                    </div>
                  )}
                  {ev.missing_points?.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-red-500 mb-1">Missing</p>
                      <ul className="space-y-0.5">
                        {ev.missing_points.map((p, i) => <li key={i} className="text-xs text-surface-700 flex gap-1"><span className="text-red-400">✗</span>{p}</li>)}
                      </ul>
                    </div>
                  )}
                  {ev.ai_feedback && <p className="mt-2 text-xs text-surface-600 italic">{ev.ai_feedback}</p>}
                </div>
              ))}

              {detailModal.submitted_pages?.length > 0 && (
                <div className="border border-surface-200 rounded-xl p-4 bg-surface-50">
                  <h4 className="font-medium text-sm text-surface-800 mb-3">Uploaded Answer Pages</h4>
                  <div className="space-y-4">
                    {detailModal.submitted_pages.map((group, idx) => (
                      <div key={`${group.question_number}-${idx}`} className="bg-white border border-surface-200 rounded-lg p-3">
                        <p className="text-xs font-semibold text-surface-600 mb-2">
                          Question {group.question_number}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {group.pages.map((page, i) => (
                            <div key={`${page.page_number}-${i}`} className="border border-surface-200 rounded-lg overflow-hidden bg-surface-50">
                              {page.signed_url ? (
                                <button
                                  type="button"
                                  onClick={() => setImagePreview({
                                    src: page.signed_url,
                                    title: `Q${group.question_number} - Page ${page.page_number}`,
                                  })}
                                  className="w-full text-left"
                                  title="Click for full-page preview"
                                >
                                  <img
                                    src={page.signed_url}
                                    alt={`Q${group.question_number} Page ${page.page_number}`}
                                    className="w-full h-36 object-cover hover:opacity-95 transition"
                                    loading="lazy"
                                  />
                                </button>
                              ) : (
                                <div className="w-full h-36 flex items-center justify-center text-xs text-surface-400">
                                  Preview unavailable
                                </div>
                              )}
                              <div className="px-2 py-1.5 bg-white border-t border-surface-200 text-[11px] text-surface-600 flex items-center justify-between gap-2">
                                <span>Page {page.page_number}</span>
                                <div className="flex items-center gap-2">
                                  {page.signed_url && (
                                    <button
                                      type="button"
                                      onClick={() => window.open(page.signed_url, '_blank', 'noopener,noreferrer')}
                                      className="text-primary-600 hover:text-primary-700 font-medium"
                                      title="Open image in new tab"
                                    >
                                      Open
                                    </button>
                                  )}
                                  <span className="truncate max-w-[110px]" title={page.gcs_path}>image</span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {detailModal.flags?.length > 0 && (
                <div className="border border-red-200 rounded-xl p-4 bg-red-50">
                  <h4 className="font-medium text-sm text-red-700 mb-2 flex items-center gap-1"><Flag size={13} />Plagiarism Flags</h4>
                  {detailModal.flags.map((f, i) => (
                    <div key={i} className="text-xs text-red-600 mb-1">
                      <span className="font-medium">{f.type}:</span> {f.details}
                      {f.similarity_score && ` (${(f.similarity_score * 100).toFixed(1)}%)`}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {imagePreview && (
        <div className="fixed inset-0 z-[60] bg-black/80 p-4 flex items-center justify-center">
          <div className="relative w-full h-full max-w-6xl max-h-[92vh] bg-black/20 rounded-xl border border-white/20 overflow-hidden">
            <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between bg-black/45 text-white px-3 py-2 rounded-lg">
              <span className="text-sm font-medium">{imagePreview.title}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.open(imagePreview.src, '_blank', 'noopener,noreferrer')}
                  className="text-xs px-2.5 py-1.5 rounded bg-white/20 hover:bg-white/30"
                >
                  Open in New Tab
                </button>
                <button
                  type="button"
                  onClick={() => setImagePreview(null)}
                  className="text-xs px-2.5 py-1.5 rounded bg-white/20 hover:bg-white/30"
                >
                  Close
                </button>
              </div>
            </div>
            <img
              src={imagePreview.src}
              alt={imagePreview.title}
              className="w-full h-full object-contain"
            />
          </div>
        </div>
      )}

      {/* Override Score Modal */}
      {overrideModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold">Override Score</h2>
              <button onClick={() => setOverrideModal(null)}><X size={18} /></button>
            </div>
            <p className="text-sm text-surface-500 mb-3">Student: {overrideModal.student_name}</p>
            <div className="mb-3">
              <label className="block text-sm font-medium mb-1">New Score</label>
              <input
                type="number"
                className="w-full border border-surface-200 rounded-lg px-3 py-2 text-sm"
                value={overrideScore}
                onChange={e => setOverrideScore(e.target.value)}
              />
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium mb-1">Note (optional)</label>
              <textarea
                rows={2}
                className="w-full border border-surface-200 rounded-lg px-3 py-2 text-sm resize-none"
                value={overrideNote}
                onChange={e => setOverrideNote(e.target.value)}
              />
            </div>
            <button onClick={handleOverride} className="w-full py-2 bg-primary-600 text-white rounded-lg text-sm font-medium">
              Apply Override
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
