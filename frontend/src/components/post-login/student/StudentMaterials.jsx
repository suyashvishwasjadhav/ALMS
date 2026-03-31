import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText, File, Presentation, Table2,
  Eye, Download, FileOutput, Sparkles, MessageSquare,
  ChevronDown, Loader2, AlertCircle, CheckCircle2,
  X, RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { materialsService } from '../../../services/materialsService';
import { coursesService } from '../../../services/coursesService';
import { useStudentUIStore } from '../../../store/studentUIStore';
import { ContextMenu } from '../../shared/ContextMenu';
import MaterialChatPanel from './MaterialChatPanel';
import { format } from 'date-fns';
import { stripMarkdownLikeToPlain } from '../../../utils/plainText';

const FILE_ICONS = {
  pdf:   { Icon: FileText,     bg: 'bg-red-100',    text: 'text-red-600' },
  docx:  { Icon: File,         bg: 'bg-blue-100',   text: 'text-blue-600' },
  pptx:  { Icon: Presentation, bg: 'bg-orange-100', text: 'text-orange-600' },
  xlsx:  { Icon: Table2,       bg: 'bg-green-100',  text: 'text-green-600' },
  other: { Icon: File,         bg: 'bg-surface-100',text: 'text-surface-500' },
};

const FileIcon = ({ type }) => {
  const { Icon, bg, text } = FILE_ICONS[type] || FILE_ICONS.other;
  return (
    <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center shrink-0`}>
      <Icon size={18} className={text} />
    </div>
  );
};

function SummaryModal({ materialId, materialName, onClose }) {
  const [summary, setSummary] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const poll = () => {
      materialsService.getSummary(materialId).then(res => {
        const d = res.data?.data;
        setSummary(d?.summary || null);
        setGenerating(!!d?.generating && !d?.summary);
        setLoaded(true);
      }).catch(() => setLoaded(true));
    };
    poll();
    const t = setInterval(poll, 3000);
    return () => clearInterval(t);
  }, [materialId]);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-100">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-primary-500" />
            <h2 className="font-black text-surface-900 italic text-base">AI Summary</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-100 text-surface-400"><X size={16} /></button>
        </div>
        <div className="px-6 py-3 bg-surface-50 border-b border-surface-100">
          <p className="text-xs text-surface-500 truncate">{materialName}</p>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-4 text-sm text-surface-700 whitespace-pre-wrap">
          {!loaded ? (
            <div className="flex items-center gap-2 py-8 text-surface-400"><Loader2 size={18} className="animate-spin" /> Loading…</div>
          ) : generating && !summary ? (
            <div className="flex flex-col items-center gap-3 py-12 text-center">
              <Loader2 size={24} className="animate-spin text-primary-500" />
              <p className="font-bold text-surface-700">Generating summary…</p>
              <p className="text-xs text-surface-400">Check back in ~30 seconds.</p>
            </div>
          ) : summary ? stripMarkdownLikeToPlain(summary) : 'No summary available.'}
        </div>
      </div>
    </div>
  );
}

export default function StudentMaterials() {
  const { selectedCourseId } = useStudentUIStore();
  const [courses, setCourses] = useState([]);
  const [activeCourseId, setActiveCourseId] = useState(selectedCourseId || '');
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(false);
  const [contextMenu, setContextMenu] = useState(null);
  const [summaryModal, setSummaryModal] = useState(null);
  const [chatMaterial, setChatMaterial] = useState(null);
  const [converting, setConverting] = useState(null);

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

  const needsPoll = materials.some((m) => !m.is_indexed || !m.ai_summary);
  useEffect(() => {
    if (!activeCourseId || !needsPoll) return;
    const t = setInterval(() => loadMaterials({ silent: true }), 3000);
    return () => clearInterval(t);
  }, [activeCourseId, needsPoll, loadMaterials]);

  const handleConvert = async (m) => {
    setConverting(m.id);
    try {
      const res = await materialsService.convertToPDF(m.id);
      const url = res.data?.data?.download_url;
      if (url) { window.open(url, '_blank'); toast.success('PDF ready!'); }
    } catch {
      toast.error('Conversion failed.');
    } finally {
      setConverting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-surface-900 italic">Materials</h1>
          <p className="text-sm text-surface-500 mt-0.5">Course materials uploaded by your guides.</p>
        </div>
        <div className="relative">
          <select
            value={activeCourseId}
            onChange={e => setActiveCourseId(e.target.value)}
            className="appearance-none pl-4 pr-8 py-2.5 text-sm font-semibold border border-surface-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="">Select a course</option>
            {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 pointer-events-none" />
        </div>
      </div>

      {!activeCourseId ? (
        <div className="text-center py-16 text-surface-400">
          <AlertCircle size={32} className="mx-auto mb-3" />
          <p className="font-bold">Select a course to view materials.</p>
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={28} className="animate-spin text-emerald-500" />
        </div>
      ) : materials.length === 0 ? (
        <div className="text-center py-16 text-surface-400">
          <FileText size={32} className="mx-auto mb-3" />
          <p className="font-bold">No materials for this course yet.</p>
          <p className="text-sm mt-1">Your guide hasn't uploaded any files yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {materials.map(m => (
            <div
              key={m.id}
              className="bg-white border border-surface-200 rounded-2xl p-4 hover:shadow-md transition-shadow"
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({ x: e.clientX, y: e.clientY, material: m });
              }}
            >
              <div className="flex items-start gap-3 mb-3">
                <FileIcon type={m.file_type} />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-surface-900 text-sm truncate">{m.original_filename}</p>
                  <p className="text-xs text-surface-400 mt-0.5">
                    {m.file_size_readable} · {m.uploaded_at ? format(new Date(m.uploaded_at), 'MMM d, yyyy') : ''}
                  </p>
                  {m.uploaded_by_name && <p className="text-xs text-surface-400">by {m.uploaded_by_name}</p>}
                </div>
              </div>

              <div className="flex items-center gap-2 mb-3 flex-wrap">
                {!m.is_indexed ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-1 rounded-full">
                    <RefreshCw size={10} className="animate-spin" /> Processing…
                  </span>
                ) : m.has_rag_index ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full">
                    <CheckCircle2 size={10} /> Q&amp;A ready
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-surface-500 bg-surface-100 px-2 py-1 rounded-full">View only (no extractable text)</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <a href={m.signed_url} target="_blank" rel="noreferrer"
                  className="flex items-center justify-center gap-1 py-2 text-xs font-semibold text-surface-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors">
                  <Eye size={12} /> View
                </a>
                <a href={m.signed_url} download={m.original_filename}
                  className="flex items-center justify-center gap-1 py-2 text-xs font-semibold text-surface-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors">
                  <Download size={12} /> Download
                </a>
                {m.file_type !== 'pdf' && (
                  <button
                    onClick={() => handleConvert(m)}
                    disabled={converting === m.id}
                    className="flex items-center justify-center gap-1 py-2 text-xs font-semibold text-surface-600 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors disabled:opacity-50"
                  >
                    {converting === m.id ? <Loader2 size={12} className="animate-spin" /> : <FileOutput size={12} />}
                    To PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setChatMaterial(m)}
                  disabled={!m.has_rag_index}
                  className="flex items-center justify-center gap-1 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed col-span-2"
                >
                  <MessageSquare size={12} /> Ask AI about this
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Context Menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          items={[
            { label: 'View', icon: Eye, onClick: () => window.open(contextMenu.material.signed_url, '_blank') },
            { label: 'AI Summary', icon: Sparkles, onClick: () => setSummaryModal(contextMenu.material) },
            {
              label: 'Ask AI',
              icon: MessageSquare,
              disabled: !contextMenu.material.has_rag_index,
              onClick: () => setChatMaterial(contextMenu.material),
            },
          ]}
        />
      )}

      {summaryModal && (
        <SummaryModal materialId={summaryModal.id} materialName={summaryModal.original_filename} onClose={() => setSummaryModal(null)} />
      )}

      {chatMaterial && (
        <MaterialChatPanel material={chatMaterial} onClose={() => setChatMaterial(null)} />
      )}
    </div>
  );
}
