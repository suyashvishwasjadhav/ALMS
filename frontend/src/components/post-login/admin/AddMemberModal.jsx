import React, { useState, useEffect } from 'react';
import { X, UserPlus, Loader2 } from 'lucide-react';
import { membersService } from '../../../services/membersService';
import toast from 'react-hot-toast';

export default function AddMemberModal({ memberType, onClose, onSuccess }) {
  const [form, setForm] = useState({ email: '', full_name: '' });
  const [loading, setLoading] = useState(false);
  const [visible, setVisible] = useState(false);

  const label = memberType === 'guide' ? 'Guide' : 'Student';

  useEffect(() => {
    // Slide-in animation
    const t = setTimeout(() => setVisible(true), 10);
    return () => clearTimeout(t);
  }, []);

  const handleClose = () => {
    setVisible(false);
    setTimeout(onClose, 300);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.email.trim() || !form.full_name.trim()) {
      toast.error('Email and Full Name are required.');
      return;
    }
    setLoading(true);
    try {
      const fn = memberType === 'guide' ? membersService.addGuide : membersService.addStudent;
      await fn({ email: form.email.trim().toLowerCase(), full_name: form.full_name.trim() });
      toast.success(`${label} added! Invitation email sent.`);
      onSuccess();
      handleClose();
    } catch (err) {
      // handled by api interceptor
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300"
        style={{ opacity: visible ? 1 : 0 }}
        onClick={handleClose}
      />

      {/* Slide-in panel */}
      <div
        className="relative w-full max-w-md h-full bg-white shadow-2xl flex flex-col transition-transform duration-300"
        style={{ transform: visible ? 'translateX(0)' : 'translateX(100%)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-surface-200">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-primary-50 flex items-center justify-center">
              <UserPlus size={18} className="text-primary-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-surface-900">Add {label}</h2>
              <p className="text-xs text-surface-500 font-medium">An invite email will be sent automatically.</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 rounded-xl text-surface-400 hover:bg-surface-100 hover:text-surface-700 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
          <div>
            <label className="block text-sm font-semibold text-surface-700 mb-1.5">
              Full Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.full_name}
              onChange={(e) => setForm((p) => ({ ...p, full_name: e.target.value }))}
              placeholder={`e.g. ${memberType === 'guide' ? 'Jane Smith' : 'John Doe'}`}
              className="w-full px-4 py-2.5 rounded-xl border border-surface-300 text-sm text-surface-900 placeholder-surface-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-surface-700 mb-1.5">
              Gmail Address <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
              placeholder={`e.g. ${memberType === 'guide' ? 'guide@example.com' : 'student@example.com'}`}
              className="w-full px-4 py-2.5 rounded-xl border border-surface-300 text-sm text-surface-900 placeholder-surface-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>

          <div className="bg-primary-50 border border-primary-100 rounded-xl px-4 py-3">
            <p className="text-xs text-primary-700 font-medium leading-relaxed">
              The {label.toLowerCase()} will receive an invitation email with a link to set their password and complete their profile. The link expires in 72 hours.
            </p>
          </div>
        </form>

        {/* Footer */}
        <div className="px-6 py-5 border-t border-surface-200 flex space-x-3">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 px-4 py-2.5 rounded-xl border border-surface-300 text-sm font-semibold text-surface-700 hover:bg-surface-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="flex-1 px-4 py-2.5 rounded-xl bg-primary-600 text-white text-sm font-bold hover:bg-primary-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center space-x-2"
          >
            {loading ? (
              <><Loader2 size={16} className="animate-spin" /><span>Adding...</span></>
            ) : (
              <><UserPlus size={16} /><span>Add {label}</span></>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
