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
import { Loader2, PenTool, Upload } from 'lucide-react';
import { diagramService } from '../../../services/diagramService';
import { coursesService } from '../../../services/coursesService';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

export default function StudentDiagrams() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTask, setActiveTask] = useState(null);
  const [files, setFiles] = useState([null, null, null]);
  const [submitting, setSubmitting] = useState(false);
  const [pollId, setPollId] = useState(null);
  const [result, setResult] = useState(null);
  const [evaluating, setEvaluating] = useState(false);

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
      .catch(() => toast.error('Failed to load tasks.'))
      .finally(() => setLoading(false));
  }, [courseId]);

  useEffect(() => { loadTasks(); }, [loadTasks]);

  useEffect(() => {
    if (!pollId) return;
    setEvaluating(true);
    const t = setInterval(async () => {
      try {
        const r = await diagramService.pollStatus(pollId);
        const d = r.data?.data || {};
        if (d.has_results) {
          clearInterval(t);
          const det = await diagramService.getSubmissionDetail(pollId);
          setResult(det.data?.data || {});
          setEvaluating(false);
          setPollId(null);
          loadTasks();
        }
      } catch {
        clearInterval(t);
        setEvaluating(false);
      }
    }, 3000);
    return () => clearInterval(t);
  }, [pollId, loadTasks]);

  const submit = async () => {
    if (!activeTask) return;
    const fd = new FormData();
    let n = 0;
    files.forEach((f, i) => {
      if (f) {
        n += 1;
        fd.append(`image_${n}`, f);
      }
    });
    if (!n) {
      toast.error('Add at least one image.');
      return;
    }
    setSubmitting(true);
    setResult(null);
    try {
      const r = await diagramService.submitDiagram(activeTask.id, fd);
      const sid = r.data?.data?.submission_id;
      toast.success(r.data?.message || 'Submitted.');
      setPollId(sid);
      setActiveTask(null);
      setFiles([null, null, null]);
    } catch (e) {
      toast.error(e.response?.data?.error || 'Submit failed.');
    } finally {
      setSubmitting(false);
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
        backgroundColor: 'rgba(16, 185, 129, 0.2)',
        borderColor: 'rgb(16, 185, 129)',
        borderWidth: 2,
      }],
    };
  };

  const deadlineOk = (t) => new Date(t.deadline) > new Date();

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-violet-50 flex items-center justify-center">
          <PenTool className="text-violet-600" size={24} />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-surface-900">Diagram tasks</h2>
          <p className="text-sm text-surface-500">Upload photos of your hand-drawn diagrams for AI evaluation.</p>
        </div>
      </div>

      <select
        className="border border-surface-200 rounded-lg px-3 py-2 text-sm"
        value={courseId}
        onChange={(e) => setCourseId(e.target.value)}
      >
        {courses.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>

      {loading && <Loader2 className="animate-spin text-primary-500" />}

      <div className="space-y-4">
        {tasks.map((t) => (
          <div key={t.id} className="bg-white border border-surface-200 rounded-xl p-4 shadow-sm">
            <div className="flex justify-between gap-2 flex-wrap">
              <div>
                <p className="font-semibold text-surface-900">{t.title}</p>
                <p className="text-sm text-surface-600 mt-1 whitespace-pre-wrap">{t.question_text}</p>
                <p className="text-xs text-surface-400 mt-2">
                  Due {new Date(t.deadline).toLocaleString()} · {t.max_marks} marks
                </p>
              </div>
              {deadlineOk(t) && (
                <button
                  type="button"
                  onClick={() => { setActiveTask(t); setResult(null); }}
                  className="self-start text-sm bg-primary-600 text-white px-4 py-2 rounded-lg font-medium"
                >
                  Submit
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {activeTask && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-lg mb-2">{activeTask.title}</h3>
            <p className="text-sm text-surface-600 mb-4">{activeTask.question_text}</p>
            <p className="text-xs text-surface-400 mb-3">Up to 3 images</p>
            <div className="grid grid-cols-3 gap-3 mb-4">
              {[0, 1, 2].map((i) => (
                <label
                  key={i}
                  className="border-2 border-dashed border-surface-200 rounded-xl h-28 flex flex-col items-center justify-center cursor-pointer hover:bg-surface-50"
                >
                  <Upload size={20} className="text-surface-400 mb-1" />
                  <span className="text-[10px] text-surface-400">Slot {i + 1}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      setFiles((prev) => {
                        const n = [...prev];
                        n[i] = f;
                        return n;
                      });
                    }}
                  />
                  {files[i] && <span className="text-[10px] text-primary-600 truncate px-1 mt-1">{files[i].name}</span>}
                </label>
              ))}
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" className="px-4 py-2 text-sm" onClick={() => setActiveTask(null)}>Cancel</button>
              <button
                type="button"
                disabled={submitting}
                onClick={submit}
                className="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
              >
                {submitting ? 'Uploading…' : 'Submit for grading'}
              </button>
            </div>
          </div>
        </div>
      )}

      {evaluating && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 text-center max-w-sm shadow-2xl">
            <Loader2 className="animate-spin mx-auto mb-4 text-primary-500" size={40} />
            <p className="font-medium text-surface-800">AI is evaluating your diagram…</p>
            <p className="text-xs text-surface-500 mt-2">This usually takes under a minute.</p>
          </div>
        </div>
      )}

      {result && Object.keys(result).length > 0 && (
        <div className="bg-white border border-surface-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h3 className="font-bold text-surface-900">Latest result</h3>
          {result.total_score != null && (
            <p className="text-2xl font-bold text-primary-700">
              Score: {result.effective_score != null ? result.effective_score.toFixed(1) : '—'} / {result.max_marks}
            </p>
          )}
          {result.marks_hidden && (
            <p className="text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
              Your instructor has not released marks yet.
            </p>
          )}
          {result.score_breakdown && Object.keys(result.score_breakdown).length > 0 && !result.marks_hidden && (
            <div className="h-64">
              <Radar data={radarData(result.score_breakdown)} options={{ scales: { r: { beginAtZero: true } } }} />
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <div>
              <p className="font-medium text-green-700 mb-1">Covered</p>
              <ul className="list-disc pl-5 text-surface-700">
                {(result.covered_aspects || []).map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </div>
            <div>
              <p className="font-medium text-red-700 mb-1">To improve</p>
              <ul className="list-disc pl-5 text-surface-700">
                {(result.missing_aspects || []).map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </div>
          </div>
          <p className="text-sm text-surface-700 leading-relaxed">{result.feedback}</p>
          <button type="button" className="text-sm text-primary-600" onClick={() => setResult(null)}>Dismiss</button>
        </div>
      )}
    </div>
  );
}
