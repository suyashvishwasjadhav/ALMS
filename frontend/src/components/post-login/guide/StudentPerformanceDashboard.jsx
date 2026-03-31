import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js';
import { Doughnut } from 'react-chartjs-2';
import { BarChart2, Download, FileText, FileSpreadsheet, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { coursesService } from '../../../services/coursesService';
import { reportsService } from '../../../services/reportsService';
import { Skeleton } from '../../shared/Skeleton';

ChartJS.register(ArcElement, Tooltip, Legend);

const GRADE_COL = {
  'A+': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  A: 'bg-green-100 text-green-800 border-green-200',
  B: 'bg-lime-100 text-lime-800 border-lime-200',
  C: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  D: 'bg-orange-100 text-orange-800 border-orange-200',
  F: 'bg-red-100 text-red-800 border-red-200',
};

function gradeBadgeClass(g) {
  return GRADE_COL[g] || 'bg-surface-100 text-surface-700 border-surface-200';
}

function useExportPolling() {
  const pollRef = useRef(null);
  const [exporting, setExporting] = useState({});

  const startExport = useCallback(async (label, exportFn) => {
    setExporting((e) => ({ ...e, [label]: true }));
    try {
      const r = await exportFn();
      const jobId = r.data?.data?.job_id;
      if (!jobId) { toast.error('Export failed.'); setExporting((e) => ({ ...e, [label]: false })); return; }
      toast('Generating report…', { icon: '⏳' });

      const poll = setInterval(async () => {
        try {
          const jr = await reportsService.pollExportJob(jobId);
          const result = jr.data?.data || {};
          if (result.status === 'done') {
            clearInterval(poll);
            setExporting((e) => ({ ...e, [label]: false }));
            if (result.format === 'csv') {
              const a = document.createElement('a');
              a.href = result.download_url;
              a.download = label + '.csv';
              a.click();
            } else {
              window.open(result.download_url, '_blank');
            }
            toast.success('Report ready! Download started.');
          } else if (result.status === 'error') {
            clearInterval(poll);
            setExporting((e) => ({ ...e, [label]: false }));
            toast.error('Report generation failed.');
          }
        } catch {
          clearInterval(poll);
          setExporting((e) => ({ ...e, [label]: false }));
        }
      }, 2000);
    } catch {
      setExporting((e) => ({ ...e, [label]: false }));
      toast.error('Export request failed.');
    }
  }, []);

  return { exporting, startExport };
}

export default function StudentPerformanceDashboard() {
  const [courses, setCourses] = useState([]);
  const [courseId, setCourseId] = useState('');
  const [loading, setLoading] = useState(false);
  const [payload, setPayload] = useState(null);
  const [detail, setDetail] = useState(null);
  const [summary, setSummary] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [override, setOverride] = useState(null);
  const [ovScore, setOvScore] = useState('');
  const [ovNote, setOvNote] = useState('');
  const [includeAI, setIncludeAI] = useState(false);

  const { exporting, startExport } = useExportPolling();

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
      .then((r) => setPayload(r.data?.data || {}))
      .catch(() => toast.error('Failed to load performance data.'))
      .finally(() => setLoading(false));
  }, [courseId]);

  useEffect(() => { load(); }, [load]);

  const students = payload?.results || [];

  const fetchSummary = async (studentId) => {
    setSummaryLoading(true);
    setSummary('');
    try {
      const r = await reportsService.getStudentAISummary(studentId, courseId);
      setSummary(r.data?.data?.summary || '');
    } catch {
      toast.error('Could not generate summary.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleOverride = async () => {
    if (!override) return;
    try {
      await reportsService.overrideMark(override.type, override.id, ovScore, ovNote);
      toast.success('Saved.');
      setOverride(null);
      load();
      if (detail) {
        const r = await reportsService.getPerformance(courseId);
        const d = r.data?.data?.results?.find((x) => x.student_id === detail.student_id);
        if (d) setDetail(d);
      }
    } catch {
      toast.error('Override failed.');
    }
  };

  const donutData = (pct) => ({
    labels: ['Score', 'Remaining'],
    datasets: [{
      data: [Math.min(100, Math.max(0, pct)), Math.max(0, 100 - pct)],
      backgroundColor: ['rgb(59, 130, 246)', 'rgb(229, 231, 235)'],
      borderWidth: 0,
    }],
  });

  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <div className="flex items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center">
          <BarChart2 className="text-blue-600" size={24} />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-surface-900">Student Performance</h2>
          <p className="text-sm text-surface-500">Aggregated grades across assignments, tests, and diagrams.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <select
          className="border border-surface-200 rounded-lg px-3 py-2 text-sm"
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button type="button" onClick={load} className="p-2 rounded-lg border border-surface-200">
          <RefreshCw size={16} />
        </button>
        <div className="flex items-center gap-2">
          <span className="text-xs text-surface-400 font-medium">Grade Sheet:</span>
          <button
            type="button"
            onClick={() => startExport('grade-sheet-pdf', () => reportsService.exportCourseGradeSheet(courseId, 'pdf'))}
            disabled={exporting['grade-sheet-pdf'] || !courseId}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-surface-200 rounded-lg hover:bg-surface-50 disabled:opacity-50 transition-colors"
          >
            {exporting['grade-sheet-pdf'] ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />}
            PDF
          </button>
          <button
            type="button"
            onClick={() => startExport('grade-sheet-csv', () => reportsService.exportCourseGradeSheet(courseId, 'csv'))}
            disabled={exporting['grade-sheet-csv'] || !courseId}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-surface-200 rounded-lg hover:bg-surface-50 disabled:opacity-50 transition-colors"
          >
            {exporting['grade-sheet-csv'] ? <Loader2 size={12} className="animate-spin" /> : <FileSpreadsheet size={12} />}
            CSV
          </button>
        </div>
      </div>

      {loading && (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}
        </div>
      )}

      {!loading && (
        <div className="overflow-x-auto border border-surface-200 rounded-xl bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-surface-100 bg-surface-50">
                <th className="text-left py-3 px-4 font-medium text-surface-600">Student</th>
                <th className="text-center py-3 px-2 font-medium text-surface-600">Grade</th>
                <th className="text-center py-3 px-2 font-medium text-surface-600">Overall</th>
                <th className="text-center py-3 px-2 font-medium text-surface-600">Asgn</th>
                <th className="text-center py-3 px-2 font-medium text-surface-600">Tests</th>
                <th className="text-center py-3 px-2 font-medium text-surface-600">Diagrams</th>
                <th className="text-right py-3 px-4" />
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.student_id} className="border-b border-surface-50 hover:bg-surface-50/80 cursor-pointer" onClick={() => { setDetail(s); setSummary(''); }}>
                  <td className="py-3 px-4">
                    <p className="font-medium text-surface-900">{s.student_name}</p>
                    <p className="text-xs text-surface-400">{s.student_email}</p>
                  </td>
                  <td className="text-center">
                    <span className={`text-xs font-bold px-2 py-1 rounded-full border ${gradeBadgeClass(s.grade)}`}>
                      {s.grade}
                    </span>
                  </td>
                  <td className="text-center font-semibold text-surface-800">{s.overall_percentage}%</td>
                  <td className="text-center text-surface-600">{s.assignments_avg ?? '—'}</td>
                  <td className="text-center text-surface-600">{s.tests_avg ?? '—'}</td>
                  <td className="text-center text-surface-600">{s.diagrams_avg ?? '—'}</td>
                  <td className="text-right px-4 text-primary-600 text-xs font-medium">View</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto my-8">
            <div className="sticky top-0 bg-white border-b border-surface-100 px-6 py-4 flex justify-between items-start z-10">
              <div>
                <h3 className="font-bold text-lg text-surface-900">{detail.student_name}</h3>
                <p className="text-xs text-surface-400">{detail.student_email}</p>
              </div>
              <button type="button" className="text-surface-400 hover:text-surface-600" onClick={() => setDetail(null)}>✕</button>
            </div>
            <div className="p-6 space-y-6">
              <div className="flex flex-wrap gap-6 items-center">
                <div className="w-36 h-36">
                  <Doughnut data={donutData(detail.overall_percentage)} options={{ cutout: '65%', plugins: { legend: { display: false } } }} />
                </div>
                <div>
                  <p className="text-surface-500 text-sm">Overall</p>
                  <p className="text-3xl font-bold text-surface-900">{detail.overall_percentage}%</p>
                  <span className={`inline-block mt-2 text-sm font-bold px-3 py-1 rounded-full border ${gradeBadgeClass(detail.grade)}`}>
                    {detail.grade}
                  </span>
                </div>
                <div className="ml-auto flex flex-col items-end gap-2">
                  <button
                    type="button"
                    onClick={() => fetchSummary(detail.student_id)}
                    className="flex items-center gap-2 bg-violet-50 text-violet-700 px-4 py-2 rounded-xl text-sm font-medium border border-violet-100"
                  >
                    <Sparkles size={16} />
                    {summaryLoading ? 'Generating…' : 'AI Summary'}
                  </button>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs text-surface-500 cursor-pointer">
                      <input type="checkbox" checked={includeAI} onChange={(e) => setIncludeAI(e.target.checked)} className="rounded" />
                      Include AI in PDF
                    </label>
                    <button
                      type="button"
                      onClick={() => startExport(`student-pdf-${detail.student_id}`, () =>
                        reportsService.exportStudentReport(detail.student_id, courseId, 'pdf', includeAI)
                      )}
                      disabled={exporting[`student-pdf-${detail.student_id}`]}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
                    >
                      {exporting[`student-pdf-${detail.student_id}`] ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />}
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => startExport(`student-csv-${detail.student_id}`, () =>
                        reportsService.exportStudentReport(detail.student_id, courseId, 'csv', false)
                      )}
                      disabled={exporting[`student-csv-${detail.student_id}`]}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-surface-200 rounded-lg hover:bg-surface-50 disabled:opacity-50"
                    >
                      {exporting[`student-csv-${detail.student_id}`] ? <Loader2 size={12} className="animate-spin" /> : <FileSpreadsheet size={12} />}
                      CSV
                    </button>
                  </div>
                </div>
              </div>
              {summary && (
                <div className="bg-violet-50/80 border border-violet-100 rounded-xl p-4 text-sm text-surface-800 leading-relaxed">
                  {summary}
                </div>
              )}

              <section>
                <h4 className="font-semibold text-surface-800 mb-2">Assignments</h4>
                <table className="w-full text-xs border border-surface-100 rounded-lg overflow-hidden">
                  <tbody>
                    {(detail.assignments || []).map((a) => (
                      <tr key={a.id} className="border-b border-surface-50">
                        <td className="py-2 px-3">{a.title}</td>
                        <td className="py-2 px-3 text-right">{a.percentage}%</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            className="text-primary-600 hover:underline"
                            onClick={() => { setOverride({ type: 'assignment', id: a.id }); setOvScore(String(a.score)); setOvNote(''); }}
                          >
                            Override
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section>
                <h4 className="font-semibold text-surface-800 mb-2">Tests</h4>
                <table className="w-full text-xs border border-surface-100 rounded-lg overflow-hidden">
                  <tbody>
                    {(detail.tests || []).map((t) => (
                      <tr key={t.id} className="border-b border-surface-50">
                        <td className="py-2 px-3">{t.title}</td>
                        <td className="py-2 px-3 text-right">{t.percentage}%</td>
                        <td className="py-2 px-3 text-right text-surface-400">—</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section>
                <h4 className="font-semibold text-surface-800 mb-2">Diagrams</h4>
                <table className="w-full text-xs border border-surface-100 rounded-lg overflow-hidden">
                  <tbody>
                    {(detail.diagrams || []).map((d) => (
                      <tr key={d.id} className="border-b border-surface-50">
                        <td className="py-2 px-3">{d.title}</td>
                        <td className="py-2 px-3 text-right">{d.percentage}%</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            className="text-primary-600 hover:underline"
                            onClick={() => { setOverride({ type: 'diagram', id: d.id }); setOvScore(String(d.score)); setOvNote(''); }}
                          >
                            Override
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          </div>
        </div>
      )}

      {override && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
          <div className="bg-white rounded-xl p-6 max-w-sm w-full shadow-xl">
            <h4 className="font-semibold mb-3">Override {override.type} score</h4>
            <input type="number" className="w-full border rounded-lg px-3 py-2 mb-2" value={ovScore} onChange={(e) => setOvScore(e.target.value)} />
            <textarea className="w-full border rounded-lg px-3 py-2 text-sm mb-3" placeholder="Note" value={ovNote} onChange={(e) => setOvNote(e.target.value)} />
            <div className="flex gap-2 justify-end">
              <button type="button" className="px-3 py-1.5 text-sm" onClick={() => setOverride(null)}>Cancel</button>
              <button type="button" className="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-sm" onClick={handleOverride}>Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
