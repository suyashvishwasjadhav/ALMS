import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Chart as ChartJS,
  RadialLinearScale,
  PointElement,
  LineElement,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';
import { Radar } from 'react-chartjs-2';
import { Eye, EyeOff, Loader2, PenTool, RefreshCw } from 'lucide-react';
import { diagramService } from '../../../services/diagramService';
import { coursesService } from '../../../services/coursesService';
import { reportsService } from '../../../services/reportsService';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

const DEFAULT_DIMS = {
  'Topic Match': 20,
  Accuracy: 25,
  'Structural Correctness': 25,
  'Visual Quality': 15,
  'Technical Correctness': 15,
};

export default function ManageDiagramEvaluation() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [subs, setSubs] = useState(null);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [overrideModal, setOverrideModal] = useState(null);
  const [ovScore, setOvScore] = useState('');
  const [ovNote, setOvNote] = useState('');

  const [form, setForm] = useState({
    title: '',
    question_text: '',
    deadline: '',
    max_marks: 20,
    ai_model: 'gemini',
  });
  const [matrixRows, setMatrixRows] = useState(
    Object.entries(DEFAULT_DIMS).map(([param, weight]) => ({ param, weight }))
  );
  const [qImage, setQImage] = useState(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    coursesService.getMyCourses().then((r) => {
      const list = r.data?.data?.courses || r.data?.courses || [];
      setCourses(list);
      if (list.length) setCourseId(list[0].id);
    }).catch(() => {});
  }, []);

  const loadTasks = useCallback(() => {
    if (!courseId) return;
    setLoading(true);
    diagramService.listTasks(courseId)
      .then((r) => setTasks(r.data?.data?.tasks || []))
      .catch(() => toast.error('Failed to load diagram tasks.'))
      .finally(() => setLoading(false));
  }, [courseId]);

  useEffect(() => { loadTasks(); }, [loadTasks]);

  const matrixSum = matrixRows.reduce((s, r) => s + Number(r.weight || 0), 0);

  const createTask = async (e) => {
    e.preventDefault();
    if (matrixSum !== 100) {
      toast.error(`Dimension weights must sum to 100 (currently ${matrixSum}).`);
      return;
    }
    const dims = {};
    matrixRows.forEach((r) => { dims[r.param] = Number(r.weight); });

    const fd = new FormData();
    fd.append('course_id', courseId);
    fd.append('title', form.title);
    fd.append('question_text', form.question_text);
    fd.append('deadline', new Date(form.deadline).toISOString());
    fd.append('max_marks', String(form.max_marks));
    fd.append('ai_model', form.ai_model);
    fd.append('evaluation_dimensions', JSON.stringify(dims));
    if (qImage) fd.append('question_image', qImage);

    setCreating(true);
    try {
      await diagramService.createTask(fd);
      toast.success('Diagram task created.');
      setForm((f) => ({ ...f, title: '', question_text: '', deadline: '' }));
      setQImage(null);
      loadTasks();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Create failed.');
    } finally {
      setCreating(false);
    }
  };

  const toggleMarks = async (taskId) => {
    try {
      const r = await diagramService.toggleMarks(taskId);
      const v = r.data?.data?.marks_visible;
      setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, marks_visible: v } : t)));
      toast.success(v ? 'Marks visible.' : 'Marks hidden.');
    } catch {
      toast.error('Toggle failed.');
    }
  };

  const loadSubs = async (taskId) => {
    if (expanded === taskId) {
      setExpanded(null);
      setSubs(null);
      return;
    }
    setExpanded(taskId);
    setLoadingSubs(true);
    try {
      const r = await diagramService.getTaskSubmissions(taskId);
      setSubs(r.data?.data || {});
    } catch {
      toast.error('Failed to load submissions.');
      setSubs(null);
    } finally {
      setLoadingSubs(false);
    }
  };

  const radarData = (breakdown) => {
    const labels = Object.keys(breakdown || {});
    const data = labels.map((k) => Number(breakdown[k]) || 0);
    return {
      labels,
      datasets: [{
        label: 'Score',
        data,
        backgroundColor: 'rgba(59, 130, 246, 0.2)',
        borderColor: 'rgb(59, 130, 246)',
        borderWidth: 2,
      }],
    };
  };

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-violet-50 flex items-center justify-center">
          <PenTool className="text-violet-600" size={24} />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-surface-900">Diagram Evaluation</h2>
          <p className="text-sm text-surface-500">Create tasks, AI-evaluate hand-drawn diagrams across five dimensions.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <label className="text-sm text-surface-600">Course</label>
        <select
          className="border border-surface-200 rounded-lg px-3 py-2 text-sm"
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button type="button" onClick={loadTasks} className="p-2 rounded-lg border border-surface-200 hover:bg-surface-50">
          <RefreshCw size={16} />
        </button>
      </div>

      <form onSubmit={createTask} className="bg-white border border-surface-200 rounded-xl p-5 space-y-4 shadow-sm">
        <h3 className="font-semibold text-surface-800">New diagram task</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            className="border rounded-lg px-3 py-2 text-sm"
            placeholder="Title"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            required
          />
          <input
            type="datetime-local"
            className="border rounded-lg px-3 py-2 text-sm"
            value={form.deadline}
            onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
            required
          />
        </div>
        <textarea
          className="w-full border rounded-lg px-3 py-2 text-sm min-h-[88px]"
          placeholder="What should the student draw?"
          value={form.question_text}
          onChange={(e) => setForm((f) => ({ ...f, question_text: e.target.value }))}
          required
        />
        <div className="flex flex-wrap gap-4 items-end">
          <div>
            <label className="text-xs text-surface-500">Max marks</label>
            <input
              type="number"
              className="border rounded-lg px-3 py-2 text-sm w-24"
              value={form.max_marks}
              onChange={(e) => setForm((f) => ({ ...f, max_marks: +e.target.value }))}
              min={1}
            />
          </div>
          <div>
            <label className="text-xs text-surface-500">AI model</label>
            <select
              className="border rounded-lg px-3 py-2 text-sm"
              value={form.ai_model}
              onChange={(e) => setForm((f) => ({ ...f, ai_model: e.target.value }))}
            >
              <option value="gemini">Gemini Vision (recommended)</option>
              <option value="groq">Other (text fallback)</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-surface-500">Reference image (optional)</label>
            <input
              type="file"
              accept="image/*"
              className="text-sm"
              onChange={(e) => setQImage(e.target.files?.[0] || null)}
            />
          </div>
        </div>

        <div>
          <p className="text-xs font-medium text-surface-600 mb-2">
            Evaluation dimensions (must sum to 100) — current: {matrixSum}
          </p>
          <div className="space-y-2">
            {matrixRows.map((row, i) => (
              <div key={i} className="flex gap-2 items-center">
                <input
                  className="flex-1 border rounded px-2 py-1 text-sm"
                  value={row.param}
                  onChange={(e) => {
                    const next = [...matrixRows];
                    next[i] = { ...next[i], param: e.target.value };
                    setMatrixRows(next);
                  }}
                />
                <input
                  type="number"
                  className="w-20 border rounded px-2 py-1 text-sm"
                  value={row.weight}
                  onChange={(e) => {
                    const next = [...matrixRows];
                    next[i] = { ...next[i], weight: +e.target.value };
                    setMatrixRows(next);
                  }}
                  min={1}
                />
              </div>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={creating || matrixSum !== 100}
          className="bg-primary-600 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50"
        >
          {creating ? <Loader2 className="animate-spin inline" size={16} /> : 'Create task'}
        </button>
      </form>

      <div className="space-y-3">
        <h3 className="font-semibold text-surface-800">Tasks</h3>
        {loading && <Loader2 className="animate-spin text-primary-500" />}
        {!loading && tasks.length === 0 && (
          <p className="text-sm text-surface-400">No diagram tasks yet.</p>
        )}
        {tasks.map((t) => (
          <div key={t.id} className="bg-white border border-surface-200 rounded-xl overflow-hidden shadow-sm">
            <div className="p-4 flex flex-wrap justify-between gap-3">
              <div>
                <p className="font-medium text-surface-900">{t.title}</p>
                <p className="text-xs text-surface-500">
                  Deadline {new Date(t.deadline).toLocaleString()} · {t.max_marks} marks · {t.submission_count ?? 0} submissions
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => toggleMarks(t.id)}
                  className="text-xs px-2 py-1 border rounded-lg flex items-center gap-1"
                >
                  {t.marks_visible ? <EyeOff size={14} /> : <Eye size={14} />}
                  {t.marks_visible ? 'Hide marks' : 'Show marks'}
                </button>
                <button
                  type="button"
                  onClick={() => loadSubs(t.id)}
                  className="text-xs px-3 py-1 bg-surface-100 rounded-lg font-medium"
                >
                  {expanded === t.id ? 'Hide submissions' : 'View submissions'}
                </button>
              </div>
            </div>
            {expanded === t.id && (
              <div className="border-t border-surface-100 p-4 bg-surface-50">
                {loadingSubs ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <div className="space-y-6">
                    {(subs?.submissions || []).map((s) => (
                      <div key={s.submission_id} className="bg-white rounded-lg border border-surface-200 p-4">
                        <div className="flex justify-between flex-wrap gap-2 mb-3">
                          <div>
                            <p className="font-medium">{s.student_name}</p>
                            <p className="text-xs text-surface-400">{s.student_email}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-bold text-primary-700">
                              {s.effective_score != null ? s.effective_score.toFixed(1) : '—'} / {t.max_marks}
                            </p>
                            <p className="text-xs text-surface-400">{s.status}</p>
                          </div>
                        </div>
                        {s.score_breakdown && Object.keys(s.score_breakdown).length > 0 && (
                          <div className="h-56 mb-4">
                            <Radar data={radarData(s.score_breakdown)} options={{ scales: { r: { beginAtZero: true } } }} />
                          </div>
                        )}
                        <div className="grid sm:grid-cols-3 gap-2 mb-3">
                          {(s.signed_image_urls || []).map((url, i) => (
                            url ? (
                              <a key={i} href={url} target="_blank" rel="noreferrer" className="block rounded-lg overflow-hidden border border-surface-200">
                                <img src={url} alt="" className="w-full h-28 object-cover" />
                              </a>
                            ) : (
                              <div key={i} className="text-xs text-surface-400">Image {i + 1}</div>
                            )
                          ))}
                        </div>
                        <p className="text-sm text-surface-700 mb-2">{s.feedback}</p>
                        <button
                          type="button"
                          className="text-xs text-primary-600 font-medium"
                          onClick={() => {
                            setOverrideModal({ id: s.submission_id, type: 'diagram', max: t.max_marks });
                            setOvScore(String(s.effective_score ?? ''));
                            setOvNote('');
                          }}
                        >
                          Override score
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {overrideModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full shadow-xl">
            <h4 className="font-semibold mb-3">Override diagram score</h4>
            <input
              type="number"
              className="w-full border rounded-lg px-3 py-2 mb-2"
              value={ovScore}
              onChange={(e) => setOvScore(e.target.value)}
            />
            <textarea
              className="w-full border rounded-lg px-3 py-2 text-sm mb-3"
              placeholder="Reason (optional)"
              value={ovNote}
              onChange={(e) => setOvNote(e.target.value)}
            />
            <div className="flex gap-2 justify-end">
              <button type="button" className="px-3 py-1.5 text-sm" onClick={() => setOverrideModal(null)}>Cancel</button>
              <button
                type="button"
                className="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-sm"
                onClick={async () => {
                  try {
                    await reportsService.overrideMark('diagram', overrideModal.id, ovScore, ovNote);
                    toast.success('Override saved.');
                    setOverrideModal(null);
                    if (expanded) loadSubs(expanded);
                  } catch {
                    toast.error('Override failed.');
                  }
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
