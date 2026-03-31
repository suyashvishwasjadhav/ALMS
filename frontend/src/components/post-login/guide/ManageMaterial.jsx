import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Upload, FileText, File, Presentation, Table2,
  Eye, Download, Trash2, Sparkles, X, Loader2,
  ChevronDown, AlertCircle, CheckCircle2, RefreshCw,
} from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import toast from 'react-hot-toast';
import { materialsService } from '../../../services/materialsService';
import { coursesService } from '../../../services/coursesService';
import { useGuideUIStore } from '../../../store/guideUIStore';
import { ContextMenu } from '../../shared/ContextMenu';
import { format } from 'date-fns';
import { stripMarkdownLikeToPlain } from '../../../utils/plainText';

const POLL_MS = 3000;

/* ── file type helpers ── */
const FILE_ICONS = {
  pdf:   { Icon: FileText,     bg: 'bg-red-100',    text: 'text-red-600' },
  docx:  { Icon: File,         bg: 'bg-blue-100',   text: 'text-blue-600' },
  pptx:  { Icon: Presentation, bg: 'bg-orange-100', text: 'text-orange-600' },
  xlsx:  { Icon: Table2,       bg: 'bg-green-100',  text: 'text-green-600' },
  other: { Icon: File,         bg: 'bg-surface-100',text: 'text-surface-500' },
};

const FileIcon = ({ type, size = 'md' }) => {
  const { Icon, bg, text } = FILE_ICONS[type] || FILE_ICONS.other;
  const s = size === 'lg' ? 'w-12 h-12' : 'w-10 h-10';
  return (
    <div className={`${s} rounded-xl ${bg} flex items-center justify-center shrink-0`}>
      <Icon size={size === 'lg' ? 22 : 18} className={text} />
    </div>
  );
};

/* ── AI Summary Modal ── */
function SummaryModal({ materialId, materialName, initialSummary, onClose }) {
  const [summary, setSummary] = useState(initialSummary || null);
  const [generating, setGenerating] = useState(!initialSummary);
  const [loading, setLoading] = useState(!initialSummary);

  const fetchSummary = useCallback(async () => {
    try {
      const res = await materialsService.getSummary(materialId);
      const d = res.data?.data;
      if (d?.summary) {
        setSummary(d.summary);
        setGenerating(false);
      } else if (d?.generating) {
        setGenerating(true);
      }
    } catch {
      toast.error('Could not load summary.');
    } finally {
      setLoading(false);
    }
  }, [materialId]);

  useEffect(() => {
    if (initialSummary) {
      setLoading(false);
      setGenerating(false);
      return;
    }
    fetchSummary();
    const id = setInterval(fetchSummary, POLL_MS);
    return () => clearInterval(id);
  }, [materialId, initialSummary, fetchSummary]);

  const formatSummary = (text) => {
    if (!text) return null;
    const plain = stripMarkdownLikeToPlain(text);
    return plain.split('\n').map((line, i) => {
      if (line.startsWith('MAIN HEADINGS:') || line.startsWith('KEY TOPICS:') || line.startsWith('OVERVIEW:')) {
        return <p key={i} className="font-black text-surface-900 italic mt-4 mb-1 text-sm uppercase tracking-wider">{line}</p>;
      }
      if (line.startsWith('- ')) {
        return <li key={i} className="text-sm text-surface-700 ml-4 list-disc">{line.slice(2)}</li>;
      }
      return line.trim() ? <p key={i} className="text-sm text-surface-700">{line}</p> : null;
    });
  };

  const done = summary && !generating;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-100">
          <div className="flex items-center gap-2">
            {done ? (
              <CheckCircle2 size={20} className="text-emerald-500" />
            ) : (
              <Sparkles size={18} className="text-primary-500" />
            )}
            <h2 className="font-black text-surface-900 italic text-base">AI Summary</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-100 text-surface-400"><X size={16} /></button>
        </div>
        <div className="px-6 py-3 bg-surface-50 border-b border-surface-100">
          <p className="text-xs text-surface-500 truncate font-medium">{materialName}</p>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading && !summary ? (
            <div className="flex items-center gap-3 text-surface-400 py-8">
              <Loader2 size={20} className="animate-spin" /> Starting summary…
            </div>
          ) : generating && !summary ? (
            <div className="flex flex-col items-center gap-4 py-12 text-center">
              <Loader2 size={28} className="animate-spin text-primary-500" />
              <p className="font-bold text-surface-700">Generating summary…</p>
              <p className="text-sm text-surface-400">Runs automatically after upload. Refreshing every few seconds.</p>
            </div>
          ) : summary ? (
            <div className="space-y-1">{formatSummary(summary)}</div>
          ) : (
            <p className="text-surface-400 text-sm py-8 text-center">No summary available.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Upload Area ── */
function UploadArea({ courseId, onUploaded }) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const onDrop = useCallback(async (acceptedFiles) => {
    if (!acceptedFiles.length || !courseId) return;
    const file = acceptedFiles[0];
    setUploading(true);
    setProgress(0);
    try {
      await materialsService.uploadMaterial(courseId, file, (e) => {
        setProgress(Math.round((e.loaded / e.total) * 100));
      });
      toast.success(`"${file.name}" uploaded — indexing & summary started in the background.`);
      onUploaded();
    } catch (err) {
      const msg = err?.response?.data?.error || 'Upload failed.';
      toast.error(msg);
    } finally {
      setUploading(false);
      setProgress(0);
    }
  }, [courseId, onUploaded]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'], 'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'] },
    maxFiles: 1,
    disabled: uploading || !courseId,
  });

  return (
    <div
      {...getRootProps()}
      className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
        isDragActive ? 'border-primary-500 bg-primary-50' :
        !courseId ? 'border-surface-200 opacity-40 cursor-not-allowed' :
        'border-surface-300 hover:border-primary-400 hover:bg-surface-50'
      }`}
    >
      <input {...getInputProps()} />
      {uploading ? (
        <div className="space-y-3">
          <Loader2 size={28} className="mx-auto animate-spin text-primary-500" />
          <p className="text-sm font-bold text-surface-700">Uploading… {progress}%</p>
          <div className="w-full max-w-xs mx-auto bg-surface-200 rounded-full h-2">
            <div className="bg-primary-600 h-2 rounded-full transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>
      ) : (
        <>
          <Upload size={28} className={`mx-auto mb-2 ${isDragActive ? 'text-primary-500' : 'text-surface-400'}`} />
          <p className="text-sm font-bold text-surface-700">
            {isDragActive ? 'Drop it here!' : 'Drag & drop or click to upload'}
          </p>
          <p className="text-xs text-surface-400 mt-1">PDF, DOCX, PPTX, XLSX — max 50 MB. Summary is generated automatically.</p>
        </>
      )}
    </div>
  );
}

/* ── Main ManageMaterial ── */
export default function ManageMaterial() {
  const { selectedCourseId } = useGuideUIStore();
  const [courses, setCourses] = useState([]);
  const [activeCourseId, setActiveCourseId] = useState(selectedCourseId || '');
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [summaryModal, setSummaryModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const summarySeenRef = useRef(new Map());

  useEffect(() => {
    coursesService.getMyCourses().then(res => {
      const list = res.data?.data?.courses || [];
      setCourses(list);
      if (!activeCourseId && list.length > 0) setActiveCourseId(String(list[0].id));
    }).catch(console.error);
  }, [activeCourseId]);

  const loadMaterials = useCallback(async (opts = { silent: false }) => {
    if (!activeCourseId) return;
    if (!opts.silent) setLoading(true);
    try {
      const res = await materialsService.listMaterials(activeCourseId);
      setMaterials(res.data?.data?.materials || []);
    } catch {
      if (!opts.silent) toast.error('Failed to load materials.');
    } finally {
      if (!opts.silent) setLoading(false);
    }
  }, [activeCourseId]);

  useEffect(() => { loadMaterials({ silent: false }); }, [loadMaterials]);

  const needsBackgroundPoll = materials.some((m) => !m.is_indexed || !m.ai_summary);

  useEffect(() => {
    if (!activeCourseId || !needsBackgroundPoll) return;
    const t = setInterval(() => {
      loadMaterials({ silent: true });
    }, POLL_MS);
    return () => clearInterval(t);
  }, [activeCourseId, needsBackgroundPoll, loadMaterials]);

  useEffect(() => {
    materials.forEach((m) => {
      const prev = summarySeenRef.current.get(m.id);
      if (prev === undefined) {
        summarySeenRef.current.set(m.id, !!m.ai_summary);
        return;
      }
      if (!prev && m.ai_summary) {
        toast.success(`AI summary ready: ${m.original_filename}`, { duration: 5000 });
      }
      summarySeenRef.current.set(m.id, !!m.ai_summary);
    });
  }, [materials]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await materialsService.deleteMaterial(deleteTarget.id);
      toast.success(`"${deleteTarget.original_filename}" deleted.`);
      setDeleteTarget(null);
      loadMaterials();
    } catch {
      toast.error('Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-surface-900 italic">Manage Materials</h1>
          <p className="text-sm text-surface-500 mt-0.5">Upload materials — indexing and AI summary run automatically. Watch for green checkmarks.</p>
        </div>
        <div className="relative">
          <select
            value={activeCourseId}
            onChange={e => setActiveCourseId(e.target.value)}
            className="appearance-none pl-4 pr-8 py-2.5 text-sm font-semibold border border-surface-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 cursor-pointer"
          >
            <option value="">Select a course</option>
            {courses.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 pointer-events-none" />
        </div>
      </div>

      <UploadArea courseId={activeCourseId} onUploaded={loadMaterials} />

      {!activeCourseId ? (
        <div className="text-center py-16 text-surface-400">
          <AlertCircle size={32} className="mx-auto mb-3" />
          <p className="font-bold">Select a course to view and upload materials.</p>
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={28} className="animate-spin text-primary-500" />
        </div>
      ) : materials.length === 0 ? (
        <div className="text-center py-16 text-surface-400">
          <Upload size={32} className="mx-auto mb-3" />
          <p className="font-bold">No materials yet for this course.</p>
          <p className="text-sm mt-1">Upload your first file above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {materials.map(m => (
            <div
              key={m.id}
              className="bg-white border border-surface-200 rounded-2xl p-4 hover:shadow-md transition-shadow group"
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({ x: e.clientX, y: e.clientY, material: m });
              }}
            >
              <div className="flex items-start gap-3 mb-3">
                <FileIcon type={m.file_type} />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-surface-900 text-sm truncate" title={m.original_filename}>
                    {m.original_filename}
                  </p>
                  <p className="text-xs text-surface-400 mt-0.5">
                    {m.file_size_readable} · {m.uploaded_at ? format(new Date(m.uploaded_at), 'MMM d, yyyy') : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  {m.is_indexed ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">
                      <CheckCircle2 size={12} className="shrink-0" /> Indexed
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-1 rounded-full">
                      <RefreshCw size={10} className="animate-spin" /> Indexing…
                    </span>
                  )}
                  <span className="text-xs text-surface-400 uppercase font-bold">{m.file_type}</span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {m.ai_summary ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">
                      <CheckCircle2 size={12} className="shrink-0" /> Summary ready
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs font-semibold text-surface-500 bg-surface-100 px-2 py-1 rounded-full">
                      <Loader2 size={10} className="animate-spin text-primary-500" /> Summary…
                    </span>
                  )}
                </div>
              </div>

              <div className="flex gap-2 mt-3 pt-3 border-t border-surface-100 flex-wrap">
                <a
                  href={m.signed_url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 text-xs font-semibold text-surface-600 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors min-w-[72px]"
                >
                  <Eye size={12} /> View
                </a>
                <a
                  href={m.signed_url}
                  download={m.original_filename}
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 text-xs font-semibold text-surface-600 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors min-w-[72px]"
                >
                  <Download size={12} /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setSummaryModal({ ...m, initialSummary: m.ai_summary || null })}
                  className="flex-1 flex items-center justify-center gap-1 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-50 rounded-lg transition-colors min-w-[72px]"
                >
                  {m.ai_summary ? <CheckCircle2 size={12} className="text-emerald-600" /> : <Sparkles size={12} />}
                  {m.ai_summary ? 'Read summary' : 'Summary'}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(m)}
                  className="py-1.5 px-2 text-xs font-semibold text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          items={[
            {
              label: 'View',
              icon: Eye,
              onClick: () => window.open(contextMenu.material.signed_url, '_blank'),
            },
            {
              label: 'Download',
              icon: Download,
              onClick: () => { const a = document.createElement('a'); a.href = contextMenu.material.signed_url; a.download = contextMenu.material.original_filename; a.click(); },
            },
            {
              label: contextMenu.material.ai_summary ? 'Read AI summary' : 'AI Summary',
              icon: Sparkles,
              onClick: () => setSummaryModal({ ...contextMenu.material, initialSummary: contextMenu.material.ai_summary || null }),
            },
            {
              label: 'Delete',
              icon: Trash2,
              danger: true,
              onClick: () => setDeleteTarget(contextMenu.material),
            },
          ]}
        />
      )}

      {summaryModal && (
        <SummaryModal
          materialId={summaryModal.id}
          materialName={summaryModal.original_filename}
          initialSummary={summaryModal.initialSummary}
          onClose={() => setSummaryModal(null)}
        />
      )}

      {deleteTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center">
                <Trash2 size={18} className="text-red-600" />
              </div>
              <h2 className="font-black text-surface-900">Delete Material?</h2>
            </div>
            <p className="text-sm text-surface-600">
              This will permanently delete <span className="font-bold">"{deleteTarget.original_filename}"</span> and its index.
            </p>
            <div className="flex gap-3">
              <button type="button" onClick={() => setDeleteTarget(null)} className="flex-1 py-2.5 rounded-xl border border-surface-200 text-sm font-semibold text-surface-700 hover:bg-surface-50">
                Cancel
              </button>
              <button type="button" onClick={handleDelete} disabled={deleting} className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-60 flex items-center justify-center gap-2">
                {deleting && <Loader2 size={14} className="animate-spin" />} Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
