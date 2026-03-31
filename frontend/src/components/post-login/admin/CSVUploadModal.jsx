import React, { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { X, Upload, FileText, CheckCircle, AlertTriangle, ChevronDown, ChevronUp, Download } from 'lucide-react';
import { membersService } from '../../../services/membersService';
import toast from 'react-hot-toast';

function downloadCSVTemplate(memberType) {
  const content =
    memberType === 'guide'
      ? 'email,full_name\nguide@example.com,Jane Smith\nguide2@example.com,Bob Jones'
      : 'email,full_name\nstudent@example.com,John Doe\nstudent2@example.com,Alice Lee';
  const blob = new Blob([content], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${memberType}_upload_template.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function CSVUploadModal({ memberType, onClose, onSuccess }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorsExpanded, setErrorsExpanded] = useState(false);

  const label = memberType === 'guide' ? 'Guides' : 'Students';

  const onDrop = useCallback((accepted) => {
    if (accepted.length > 0) setFile(accepted[0]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'text/csv': ['.csv'] },
    maxFiles: 1,
  });

  const handleUpload = async () => {
    if (!file) { toast.error('Please select a CSV file first.'); return; }
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const fn = memberType === 'guide'
        ? membersService.bulkUploadGuides
        : membersService.bulkUploadStudents;
      const res = await fn(formData);
      setResult(res.data?.data);
      const { created, skipped, errors } = res.data?.data?.summary || {};
      toast.success(`Done! ${created} added, ${skipped} skipped, ${errors} errors.`);
      if (created > 0) onSuccess();
    } catch {
      // handled by interceptor
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-surface-200">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-green-50 flex items-center justify-center">
              <Upload size={18} className="text-green-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-surface-900">Bulk Upload {label}</h2>
              <p className="text-xs text-surface-500 font-medium">Upload a CSV file to add multiple {label.toLowerCase()} at once.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl text-surface-400 hover:bg-surface-100 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-6 space-y-5">
          {/* Template download */}
          <div className="flex items-center justify-between bg-surface-50 rounded-xl px-4 py-3 border border-surface-200">
            <div>
              <p className="text-sm font-semibold text-surface-700">Need a template?</p>
              <p className="text-xs text-surface-500">Required columns: <code className="bg-surface-200 px-1 rounded">email</code>, <code className="bg-surface-200 px-1 rounded">full_name</code></p>
            </div>
            <button
              onClick={() => downloadCSVTemplate(memberType)}
              className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-primary-600 text-white text-xs font-bold hover:bg-primary-700 transition-colors"
            >
              <Download size={13} />
              <span>Download Template</span>
            </button>
          </div>

          {/* Dropzone */}
          {!result && (
            <div
              {...getRootProps()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                isDragActive
                  ? 'border-primary-400 bg-primary-50'
                  : file
                  ? 'border-green-400 bg-green-50'
                  : 'border-surface-300 hover:border-primary-400 hover:bg-surface-50'
              }`}
            >
              <input {...getInputProps()} />
              {file ? (
                <div className="space-y-2">
                  <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                    <FileText size={24} className="text-green-600" />
                  </div>
                  <p className="text-sm font-bold text-surface-900">{file.name}</p>
                  <p className="text-xs text-surface-500">{(file.size / 1024).toFixed(1)} KB — Click or drag to replace</p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="w-12 h-12 bg-surface-100 rounded-full flex items-center justify-center mx-auto">
                    <Upload size={24} className="text-surface-400" />
                  </div>
                  <p className="text-sm font-semibold text-surface-700">
                    {isDragActive ? 'Drop the CSV file here' : 'Drag & drop or click to select'}
                  </p>
                  <p className="text-xs text-surface-400">CSV files only · Max 5 MB</p>
                </div>
              )}
            </div>
          )}

          {/* Results */}
          {result && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                  <p className="text-2xl font-black text-green-600">{result.summary.created}</p>
                  <p className="text-xs font-semibold text-green-700 mt-0.5">Added</p>
                </div>
                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 text-center">
                  <p className="text-2xl font-black text-yellow-600">{result.summary.skipped}</p>
                  <p className="text-xs font-semibold text-yellow-700 mt-0.5">Skipped</p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-center">
                  <p className="text-2xl font-black text-red-600">{result.summary.errors}</p>
                  <p className="text-xs font-semibold text-red-700 mt-0.5">Errors</p>
                </div>
              </div>

              {result.errors?.length > 0 && (
                <div className="border border-red-200 rounded-xl overflow-hidden">
                  <button
                    onClick={() => setErrorsExpanded((p) => !p)}
                    className="w-full flex items-center justify-between px-4 py-3 bg-red-50 text-sm font-semibold text-red-700 hover:bg-red-100 transition-colors"
                  >
                    <span className="flex items-center space-x-2">
                      <AlertTriangle size={14} />
                      <span>{result.errors.length} row error{result.errors.length !== 1 ? 's' : ''}</span>
                    </span>
                    {errorsExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                  {errorsExpanded && (
                    <div className="px-4 py-3 space-y-1.5 max-h-40 overflow-y-auto">
                      {result.errors.map((e, i) => (
                        <div key={i} className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">
                          <span className="font-bold">Row {e.row}{e.email ? ` (${e.email})` : ''}: </span>
                          {e.reason}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-surface-200 flex space-x-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl border border-surface-300 text-sm font-semibold text-surface-700 hover:bg-surface-50 transition-colors"
          >
            {result ? 'Close' : 'Cancel'}
          </button>
          {!result && (
            <button
              onClick={handleUpload}
              disabled={!file || loading}
              className="flex-1 px-4 py-2.5 rounded-xl bg-green-600 text-white text-sm font-bold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center space-x-2"
            >
              {loading ? (
                <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /><span>Uploading...</span></>
              ) : (
                <><Upload size={15} /><span>Upload & Process</span></>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
