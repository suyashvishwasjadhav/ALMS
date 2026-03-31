import React, { useState, useEffect } from 'react';
import { X, Columns, Plus, Trash2, Loader2 } from 'lucide-react';
import { membersService } from '../../../services/membersService';
import toast from 'react-hot-toast';

export default function CustomColumnsModal({ memberType, onClose, onColumnsChanged }) {
  const [columns, setColumns] = useState([]);
  const [newColName, setNewColName] = useState('');
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const label = memberType === 'guide' ? 'Guide' : 'Student';

  useEffect(() => {
    fetchColumns();
  }, []);

  const fetchColumns = async () => {
    setLoading(true);
    try {
      const res = await membersService.listColumns(memberType);
      setColumns(res.data?.data?.columns || []);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  const handleAdd = async () => {
    const trimmed = newColName.trim();
    if (!trimmed) { toast.error('Column name cannot be empty.'); return; }
    setAdding(true);
    try {
      await membersService.createColumn({
        name: trimmed,
        target_type: memberType,
        display_order: columns.length,
      });
      toast.success(`Column "${trimmed}" added.`);
      setNewColName('');
      await fetchColumns();
      onColumnsChanged?.();
    } catch { /* handled by interceptor */ }
    finally { setAdding(false); }
  };

  const handleDelete = async (col) => {
    setDeletingId(col.id);
    try {
      await membersService.deleteColumn(col.id);
      toast.success(`Column "${col.name}" deleted.`);
      await fetchColumns();
      onColumnsChanged?.();
    } catch { /* handled by interceptor */ }
    finally { setDeletingId(null); setConfirmDelete(null); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-surface-200">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 flex items-center justify-center">
              <Columns size={18} className="text-indigo-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-surface-900">Manage Columns</h2>
              <p className="text-xs text-surface-500 font-medium">Custom columns for {label} table · Max 10</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl text-surface-400 hover:bg-surface-100 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-6 space-y-4">
          {/* Column list */}
          <div className="space-y-2 min-h-[80px]">
            {loading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 size={20} className="animate-spin text-surface-400" />
              </div>
            ) : columns.length === 0 ? (
              <div className="text-center py-6 text-surface-400">
                <Columns size={28} className="mx-auto mb-2 opacity-40" />
                <p className="text-sm font-medium">No custom columns yet.</p>
              </div>
            ) : (
              columns.map((col) => (
                <div key={col.id} className="flex items-center justify-between px-4 py-2.5 bg-surface-50 rounded-xl border border-surface-200">
                  <div>
                    <span className="text-sm font-semibold text-surface-800">{col.name}</span>
                    <span className="ml-2 text-xs text-surface-400 font-medium">order: {col.display_order}</span>
                  </div>
                  {confirmDelete?.id === col.id ? (
                    <div className="flex items-center space-x-2">
                      <span className="text-xs text-red-600 font-semibold">Confirm?</span>
                      <button
                        onClick={() => handleDelete(col)}
                        disabled={deletingId === col.id}
                        className="px-2 py-1 text-xs bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 transition-colors disabled:opacity-50"
                      >
                        {deletingId === col.id ? '...' : 'Yes'}
                      </button>
                      <button
                        onClick={() => setConfirmDelete(null)}
                        className="px-2 py-1 text-xs bg-surface-200 text-surface-700 rounded-lg font-bold hover:bg-surface-300 transition-colors"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDelete(col)}
                      className="p-1.5 rounded-lg text-surface-400 hover:bg-red-50 hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Add column */}
          <div className="border-t border-surface-200 pt-4">
            <label className="block text-sm font-semibold text-surface-700 mb-2">Add New Column</label>
            <div className="flex space-x-2">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
                placeholder="e.g. Department, Batch, Employee ID…"
                className="flex-1 px-4 py-2.5 rounded-xl border border-surface-300 text-sm text-surface-900 placeholder-surface-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
              <button
                onClick={handleAdd}
                disabled={adding || columns.length >= 10}
                className="px-4 py-2.5 rounded-xl bg-primary-600 text-white text-sm font-bold hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center space-x-1.5"
              >
                {adding ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                <span>Add</span>
              </button>
            </div>
            {columns.length >= 10 && (
              <p className="text-xs text-red-500 font-medium mt-1.5">Maximum of 10 columns reached.</p>
            )}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-surface-200">
          <button
            onClick={onClose}
            className="w-full px-4 py-2.5 rounded-xl bg-surface-100 text-sm font-semibold text-surface-700 hover:bg-surface-200 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
