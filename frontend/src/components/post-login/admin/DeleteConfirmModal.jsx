import React from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

export default function DeleteConfirmModal({ memberType, memberName, onClose, onConfirm, loading }) {
  const label = memberType === 'guide' ? 'Guide' : 'Student';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-6 py-6 text-center space-y-4">
          <div className="w-14 h-14 bg-red-100 rounded-2xl flex items-center justify-center mx-auto">
            <AlertTriangle size={26} className="text-red-500" />
          </div>
          <div>
            <h2 className="text-lg font-black text-surface-900">Remove {label}?</h2>
            <p className="text-sm text-surface-600 font-medium mt-1.5 leading-relaxed">
              Are you sure you want to remove{' '}
              <span className="font-bold text-surface-900">{memberName}</span>{' '}
              from this organisation? Their account will be deactivated.
            </p>
          </div>
        </div>
        <div className="px-6 pb-6 flex space-x-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2.5 rounded-xl border border-surface-300 text-sm font-semibold text-surface-700 hover:bg-surface-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="flex-1 px-4 py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center space-x-2"
          >
            {loading ? (
              <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /><span>Removing...</span></>
            ) : (
              <><Trash2 size={15} /><span>Yes, Remove</span></>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
