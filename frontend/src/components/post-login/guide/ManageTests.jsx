import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { CheckCircle, Loader2, Pencil, RotateCcw, Trash2, X } from 'lucide-react';

import { useTestGenerationPolling } from '../../../hooks/useTestGenerationPolling';
import { useGuideUIStore } from '../../../store/guideUIStore';
import { coursesService } from '../../../services/coursesService';
import { testsService } from '../../../services/testsService';
import ProctorAnalytics from './ProctorAnalytics';

const AI_MODELS = [
  { value: 'groq', label: 'Groq — Llama 3.3-70B' },
  { value: 'stepfun', label: 'StepFun 3.5 Flash (free)' },
  { value: 'nemotron', label: 'NVIDIA Nemotron 3 Super (free)' },
  { value: 'qwen3', label: 'Qwen 3.6 Plus (free)' },
];

function buildInitialForm(proctorOnly) {
  return {
    title: '',
    test_type: 'mcq',
    difficulty: 'medium',
    delivery_mode: proctorOnly ? 'proctor' : 'normal',
    question_count: 10,
    marks_per_question: 1,
    time_limit_minutes: 30,
    ai_model: 'groq',
    topic: '',
    document: null,
  };
}

/**
 * @param {{ proctorOnly?: boolean }} props
 * When proctorOnly is true (sidebar "Proctor Tests"), list and generate only proctored tests.
 */
export default function ManageTests({ proctorOnly = false }) {
  const setActiveSection = useGuideUIStore((s) => s.setActiveSection);

  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(false);

  const [sourceType, setSourceType] = useState('topic');
  const [form, setForm] = useState(() => buildInitialForm(proctorOnly));

  const [taskId, setTaskId] = useState(null);

  const [editingTest, setEditingTest] = useState(null);
  const [editingQuestions, setEditingQuestions] = useState([]);
  const [showResultsFor, setShowResultsFor] = useState(null);
  const [results, setResults] = useState([]);
  const [proctorAnalytics, setProctorAnalytics] = useState(null);
  const [retakeModal, setRetakeModal] = useState(null);
  const [retakeRows, setRetakeRows] = useState([]);
  const [retakeLoading, setRetakeLoading] = useState(false);
  const [retakeStudentId, setRetakeStudentId] = useState('');
  const [retakeSubmitting, setRetakeSubmitting] = useState(false);

  useEffect(() => {
    coursesService.getMyCourses()
      .then((res) => {
        const list = res.data?.data?.courses || res.data?.courses || [];
        setCourses(list);
        if (list.length) setCourseId(list[0].id);
      })
      .catch(() => toast.error('Failed to load courses.'));
  }, []);

  const loadTests = useCallback(() => {
    if (!courseId) return;
    setLoading(true);
    testsService.listTests(courseId)
      .then((res) => setTests(res.data?.data?.tests || []))
      .catch(() => toast.error('Failed to load tests.'))
      .finally(() => setLoading(false));
  }, [courseId]);

  useEffect(() => { loadTests(); }, [loadTests]);

  useEffect(() => {
    if (proctorOnly) setForm((s) => ({ ...s, delivery_mode: 'proctor' }));
  }, [proctorOnly]);

  const filteredTests = useMemo(
    () => (proctorOnly ? tests.filter((t) => t.delivery_mode === 'proctor') : tests),
    [tests, proctorOnly],
  );

  const handleGenerate = async () => {
    if (!form.title.trim()) return toast.error('Title is required.');
    if (sourceType === 'topic' && !form.topic.trim()) return toast.error('Topic is required.');
    if (sourceType === 'document' && !form.document) return toast.error('Document is required.');
    if (!courseId) return toast.error('Select a course.');

    const fd = new FormData();
    fd.append('course_id', courseId);
    fd.append('title', form.title);
    fd.append('test_type', form.test_type);
    fd.append('difficulty', form.difficulty);
    fd.append('delivery_mode', (proctorOnly || form.delivery_mode === 'proctor') ? 'proctor' : 'normal');
    fd.append('question_count', String(form.question_count));
    fd.append('marks_per_question', String(form.marks_per_question));
    fd.append('time_limit_minutes', String(form.time_limit_minutes));
    fd.append('ai_model', form.ai_model);
    fd.append('source_type', sourceType);
    if (sourceType === 'topic') fd.append('topic', form.topic);
    if (sourceType === 'document' && form.document) fd.append('document', form.document);

    try {
      const res = await testsService.generateTest(fd);
      const data = res.data?.data || {};
      setTaskId(data.task_id);
      toast.success('Generation started.');
    } catch (e) {
      const err = e.response?.data?.error;
      const text =
        typeof err === 'string'
          ? err
          : err != null
            ? JSON.stringify(err)
            : e.message || 'Failed to generate test.';
      toast.error(text);
    }
  };

  const selectForEdit = useCallback(async (testId) => {
    try {
      const res = await testsService.getTest(testId);
      const data = res.data?.data || {};
      setEditingTest(data.test);
      setEditingQuestions(data.questions || []);
    } catch {
      toast.error('Failed to load test detail.');
    }
  }, []);

  const onGenerationDone = useCallback((status, data) => {
    if (status === 'complete') {
      toast.success(`Test generated with ${data?.question_count ?? '?'} questions.`);
      setTaskId(null);
      loadTests();
      const tid = data?.test_id;
      if (tid) selectForEdit(tid);
    } else {
      const msg = data?.error || 'Question generation failed. Check Celery is running and AI keys are set.';
      toast.error(msg);
      setTaskId(null);
    }
  }, [loadTests, selectForEdit]);

  const generationStatus = useTestGenerationPolling(taskId, onGenerationDone);

  const saveEdits = async () => {
    if (!editingTest) return;
    try {
      await testsService.updateTest(editingTest.id, {
        title: editingTest.title,
        time_limit_minutes: editingTest.time_limit_minutes,
        delivery_mode: editingTest.delivery_mode || 'normal',
        questions: editingQuestions,
      });
      toast.success('Test updated.');
      loadTests();
    } catch (e) {
      toast.error(e.response?.data?.error || 'Update failed.');
    }
  };

  const togglePublish = async (id) => {
    try {
      await testsService.togglePublish(id);
      loadTests();
    } catch {
      toast.error('Publish toggle failed.');
    }
  };

  const deleteTest = async (id) => {
    try {
      await testsService.deleteTest(id);
      toast.success('Test deleted.');
      if (editingTest?.id === id) {
        setEditingTest(null);
        setEditingQuestions([]);
      }
      loadTests();
    } catch (e) {
      // api.js interceptor already toasts error.response.data.error — avoid duplicate toasts
      if (!e.response?.data?.error) {
        toast.error('Delete failed.');
      }
    }
  };

  const loadResults = async (testId) => {
    setShowResultsFor(testId);
    try {
      const res = await testsService.getTestResults(testId);
      setResults(res.data?.data?.attempts || []);
    } catch {
      toast.error('Failed to load results.');
    }
  };

  const openRetakeModal = async (t) => {
    setRetakeModal(t);
    setRetakeStudentId('');
    setRetakeRows([]);
    setRetakeLoading(true);
    try {
      const res = await testsService.getTestResults(t.id);
      setRetakeRows(res.data?.data?.attempts || []);
    } catch {
      toast.error('Failed to load attempts.');
      setRetakeModal(null);
    } finally {
      setRetakeLoading(false);
    }
  };

  const retakeCandidates = useMemo(() => {
    const byStudent = new Map();
    for (const r of retakeRows) {
      const prev = byStudent.get(r.student_id);
      const n = r.attempt_number ?? 1;
      const pn = prev ? (prev.attempt_number ?? 1) : -1;
      if (!prev || n > pn) byStudent.set(r.student_id, r);
    }
    return [...byStudent.values()].filter(
      (r) => r.status === 'submitted' || r.status === 'auto_submitted',
    );
  }, [retakeRows]);

  const confirmAllowRetake = async () => {
    if (!retakeModal || !retakeStudentId) return;
    setRetakeSubmitting(true);
    try {
      await testsService.allowStudentRetake(retakeModal.id, retakeStudentId);
      toast.success('A new attempt is open for that student.');
      setRetakeModal(null);
      loadTests();
    } catch (e) {
      const err = e.response?.data?.error;
      toast.error(typeof err === 'string' ? err : err != null ? JSON.stringify(err) : 'Could not open a new attempt.');
    } finally {
      setRetakeSubmitting(false);
    }
  };

  const totalMarksDraft = useMemo(
    () => editingQuestions.reduce((acc, q) => acc + Number(q.marks || 0), 0),
    [editingQuestions],
  );

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-surface-900">{proctorOnly ? 'Proctor Tests' : 'Manage Tests'}</h2>
        {proctorOnly ? (
          <p className="text-sm text-surface-500 mt-1 max-w-2xl">
            Create and manage proctored exams. New tests generated here are always <strong>Proctored</strong>.{' '}
            <button
              type="button"
              className="text-primary-600 font-semibold hover:underline"
              onClick={() => setActiveSection('tests')}
            >
              Manage Tests
            </button>{' '}
            lists all tests (normal and proctored) for the same courses.
          </p>
        ) : null}
      </div>

      <div className="bg-white border border-surface-200 rounded-xl p-4 space-y-3">
        <h3 className="font-semibold">{proctorOnly ? 'Generate Proctored Test' : 'Generate New Test'}</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select className="input" value={courseId || ''} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">Select course</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input
            className="input"
            placeholder="Test title"
            value={form.title ?? ''}
            onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
          />
          <select className="input" value={form.ai_model ?? 'groq'} onChange={(e) => setForm((s) => ({ ...s, ai_model: e.target.value }))}>
            {AI_MODELS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>

          <select className="input" value={form.test_type ?? 'mcq'} onChange={(e) => setForm((s) => ({ ...s, test_type: e.target.value }))}>
            <option value="mcq">MCQ</option>
            <option value="subjective">Subjective</option>
          </select>
          <select className="input" value={form.difficulty ?? 'medium'} onChange={(e) => setForm((s) => ({ ...s, difficulty: e.target.value }))}>
            <option value="simple">Simple</option>
            <option value="medium">Medium</option>
            <option value="difficult">Difficult</option>
            <option value="tricky">Tricky</option>
          </select>
          {proctorOnly ? (
            <div className="input flex items-center justify-center text-sm font-semibold bg-purple-50 border-purple-100 text-purple-900">
              Proctored
            </div>
          ) : (
            <select className="input" value={form.delivery_mode ?? 'normal'} onChange={(e) => setForm((s) => ({ ...s, delivery_mode: e.target.value }))}>
              <option value="normal">Normal</option>
              <option value="proctor">Proctor</option>
            </select>
          )}

          <input
            type="number"
            min="1"
            className="input"
            value={Number.isFinite(Number(form.question_count)) ? form.question_count : 10}
            onChange={(e) => {
              const v = e.target.value;
              const n = parseInt(v, 10);
              setForm((s) => ({
                ...s,
                question_count: v === '' || Number.isNaN(n) ? s.question_count : Math.max(1, Math.min(100, n)),
              }));
            }}
            placeholder="Question count"
          />
          <input
            type="number"
            min="1"
            className="input"
            value={Number.isFinite(Number(form.marks_per_question)) ? form.marks_per_question : 1}
            onChange={(e) => {
              const v = e.target.value;
              const n = parseInt(v, 10);
              setForm((s) => ({
                ...s,
                marks_per_question: v === '' || Number.isNaN(n) ? s.marks_per_question : Math.max(1, Math.min(100, n)),
              }));
            }}
            placeholder="Marks / question"
          />
          <input
            type="number"
            min="5"
            className="input"
            value={Number.isFinite(Number(form.time_limit_minutes)) ? form.time_limit_minutes : 30}
            onChange={(e) => {
              const v = e.target.value;
              const n = parseInt(v, 10);
              setForm((s) => ({
                ...s,
                time_limit_minutes: v === '' || Number.isNaN(n) ? s.time_limit_minutes : Math.max(5, Math.min(480, n)),
              }));
            }}
            placeholder="Time limit (minutes)"
          />
        </div>

        <div className="flex items-center gap-3">
          <select className="input w-40" value={sourceType || 'topic'} onChange={(e) => setSourceType(e.target.value)}>
            <option value="topic">Topic</option>
            <option value="document">Document</option>
          </select>
          {sourceType === 'topic' ? (
            <input className="input flex-1" placeholder="Topic" value={form.topic ?? ''} onChange={(e) => setForm((s) => ({ ...s, topic: e.target.value }))} />
          ) : (
            <input type="file" className="input flex-1" onChange={(e) => setForm((s) => ({ ...s, document: e.target.files?.[0] || null }))} />
          )}
          <button className="btn-primary px-4 py-2 rounded-lg text-white bg-primary-600" onClick={handleGenerate}>
            Generate
          </button>
        </div>

        {generationStatus === 'generating' && (
          <div className="flex items-center gap-3 p-3 bg-primary-50 rounded-lg border border-primary-200">
            <Loader2 className="animate-spin text-primary-600" size={16} />
            <span className="text-primary-700 text-sm font-medium">Generating questions... This may take 20-30 seconds.</span>
          </div>
        )}
      </div>

      <div className="bg-white border border-surface-200 rounded-xl p-4">
        <h3 className="font-semibold mb-3">{proctorOnly ? 'Your Proctored Tests' : 'Generated Tests'}</h3>
        {loading ? (
          <div className="py-8 text-center"><Loader2 className="animate-spin inline-block" /></div>
        ) : filteredTests.length === 0 ? (
          <p className="text-sm text-surface-500 py-6 text-center">
            {proctorOnly
              ? 'No proctored tests for this course yet. Generate one above, or switch course.'
              : 'No tests yet. Generate one above.'}
          </p>
        ) : (
          <div className="space-y-2">
            {filteredTests.map((t) => (
              <div key={t.id} className="border rounded-lg p-3 flex items-center justify-between">
                <div>
                  <div className="font-medium">{t.title}</div>
                  <div className="text-xs text-surface-500">
                    {t.test_type.toUpperCase()} | {t.difficulty} | {t.delivery_mode === 'proctor' ? 'Proctored' : 'Normal'} | {t.question_count} questions | {t.total_marks} marks
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button className="px-2 py-1 text-xs border rounded" onClick={() => selectForEdit(t.id)}>
                    <Pencil size={13} className="inline mr-1" />Edit
                  </button>
                  {t.delivery_mode === 'proctor' ? (
                    <button
                      className="px-2 py-1 text-xs border border-purple-200 rounded text-purple-700 bg-purple-50 hover:bg-purple-100 font-medium"
                      onClick={() => setProctorAnalytics({ id: t.id, title: t.title })}
                    >
                      🛡 Proctor Analytics
                    </button>
                  ) : (
                    <button className="px-2 py-1 text-xs border rounded" onClick={() => loadResults(t.id)}>Results</button>
                  )}
                  <button className="px-2 py-1 text-xs border rounded" onClick={() => togglePublish(t.id)}>
                    {t.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  {t.is_published ? (
                    <button
                      type="button"
                      className="px-2 py-1 text-xs border border-primary-200 rounded text-primary-700 bg-primary-50 hover:bg-primary-100 font-medium"
                      title="Open attempt 2 for a student who already submitted"
                      onClick={() => openRetakeModal(t)}
                    >
                      <RotateCcw size={13} className="inline mr-1" />
                      New attempt
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={t.is_published}
                    title={t.is_published ? 'Unpublish this test before you can delete it.' : 'Delete this test'}
                    className={`px-2 py-1 text-xs border rounded inline-flex items-center ${
                      t.is_published
                        ? 'text-surface-400 border-surface-200 cursor-not-allowed opacity-60'
                        : 'text-red-600'
                    }`}
                    onClick={() => !t.is_published && deleteTest(t.id)}
                  >
                    <Trash2 size={13} className="inline mr-1" />Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {editingTest && (
        <div className="bg-white border border-surface-200 rounded-xl p-4 space-y-3">
          <h3 className="font-semibold flex items-center gap-2">
            <CheckCircle size={16} className="text-green-600" />
            Preview & Edit Before Publish
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input className="input" value={editingTest.title ?? ''} onChange={(e) => setEditingTest((s) => ({ ...s, title: e.target.value }))} />
            <input
              type="number"
              className="input"
              value={editingTest.time_limit_minutes != null ? editingTest.time_limit_minutes : 30}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setEditingTest((s) => ({
                  ...s,
                  time_limit_minutes: Number.isNaN(v) ? s.time_limit_minutes : Math.max(5, v),
                }));
              }}
              placeholder="Time limit (minutes)"
            />
            <select
              className="input"
              value={editingTest.delivery_mode || 'normal'}
              onChange={(e) => setEditingTest((s) => ({ ...s, delivery_mode: e.target.value }))}
            >
              <option value="normal">Normal delivery</option>
              <option value="proctor">Proctored</option>
            </select>
          </div>
          <div className="text-sm text-surface-500">Draft total marks: {totalMarksDraft}</div>
          <div className="space-y-3 max-h-[480px] overflow-auto pr-1">
            {editingQuestions.map((q, idx) => (
              <div key={q.id} className="border rounded-lg p-3">
                <div className="text-xs text-surface-500 mb-2">Q{idx + 1}</div>
                <textarea className="input w-full min-h-[70px]" value={q.question_text ?? ''}
                  onChange={(e) => setEditingQuestions((prev) => prev.map((x) => x.id === q.id ? { ...x, question_text: e.target.value } : x))} />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2">
                  <input className="input" placeholder="Option A" value={q.option_a || ''} onChange={(e) => setEditingQuestions((p) => p.map((x) => x.id === q.id ? { ...x, option_a: e.target.value } : x))} />
                  <input className="input" placeholder="Option B" value={q.option_b || ''} onChange={(e) => setEditingQuestions((p) => p.map((x) => x.id === q.id ? { ...x, option_b: e.target.value } : x))} />
                  <input className="input" placeholder="Option C" value={q.option_c || ''} onChange={(e) => setEditingQuestions((p) => p.map((x) => x.id === q.id ? { ...x, option_c: e.target.value } : x))} />
                  <input className="input" placeholder="Option D" value={q.option_d || ''} onChange={(e) => setEditingQuestions((p) => p.map((x) => x.id === q.id ? { ...x, option_d: e.target.value } : x))} />
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <select className="input" value={q.correct_option || ''} onChange={(e) => setEditingQuestions((p) => p.map((x) => x.id === q.id ? { ...x, correct_option: e.target.value } : x))}>
                    <option value="">Correct option</option>
                    <option value="A">A</option>
                    <option value="B">B</option>
                    <option value="C">C</option>
                    <option value="D">D</option>
                  </select>
                  <input
                    type="number"
                    className="input"
                    value={q.marks != null ? q.marks : 1}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      setEditingQuestions((p) => p.map((x) => x.id === q.id ? { ...x, marks: Number.isNaN(v) ? x.marks : Math.max(1, v) } : x));
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <button className="btn-primary px-4 py-2 rounded-lg text-white bg-primary-600" onClick={saveEdits}>Save Changes</button>
        </div>
      )}

      {proctorAnalytics && (
        <ProctorAnalytics
          testId={proctorAnalytics.id}
          testTitle={proctorAnalytics.title}
          onClose={() => setProctorAnalytics(null)}
        />
      )}

      {showResultsFor && (
        <div className="bg-white border border-surface-200 rounded-xl p-4">
          <h3 className="font-semibold mb-2">Student Results</h3>
          {!results.length ? (
            <div className="text-sm text-surface-500">No attempts yet.</div>
          ) : (
            <div className="space-y-2">
              {results.map((r) => (
                <div key={r.attempt_id} className="border rounded p-2 text-sm flex justify-between gap-2">
                  <div>
                    <span className="font-medium">
                      Attempt {r.attempt_number ?? 1}
                    </span>
                    {' · '}
                    {r.student_name} ({r.student_email})
                  </div>
                  <div className="shrink-0">{r.status} | {r.score ?? '-'} ({r.percentage ?? '-'}%)</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {retakeModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 relative">
            <button
              type="button"
              className="absolute top-3 right-3 p-1 rounded-lg text-surface-500 hover:bg-surface-100"
              onClick={() => setRetakeModal(null)}
              aria-label="Close"
            >
              <X size={18} />
            </button>
            <h3 className="text-lg font-semibold text-surface-900 pr-8">Allow a new attempt</h3>
            <p className="text-sm text-surface-500 mt-1 mb-4">
              {retakeModal.title} — opens attempt 2 (or 3…) for a student who has already submitted their latest
              attempt.
            </p>
            {retakeLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="animate-spin text-primary-600" size={28} />
              </div>
            ) : retakeCandidates.length === 0 ? (
              <p className="text-sm text-surface-600 py-4">
                No students with a completed attempt yet. Results must show at least one submitted attempt before you
                can grant a retake.
              </p>
            ) : (
              <>
                <label className="block text-xs font-medium text-surface-600 mb-1">Student</label>
                <select
                  className="input w-full mb-4"
                  value={retakeStudentId}
                  onChange={(e) => setRetakeStudentId(e.target.value)}
                >
                  <option value="">Select student…</option>
                  {retakeCandidates.map((r) => (
                    <option key={r.student_id} value={r.student_id}>
                      {r.student_name} — last was attempt {r.attempt_number ?? 1} ({r.status})
                    </option>
                  ))}
                </select>
                <div className="flex justify-end gap-2">
                  <button type="button" className="px-4 py-2 text-sm border rounded-lg" onClick={() => setRetakeModal(null)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!retakeStudentId || retakeSubmitting}
                    className="px-4 py-2 text-sm rounded-lg bg-primary-600 text-white font-medium disabled:opacity-50"
                    onClick={confirmAllowRetake}
                  >
                    {retakeSubmitting ? 'Saving…' : 'Open new attempt'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
