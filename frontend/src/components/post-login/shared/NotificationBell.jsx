import React, { useEffect, useRef, useState } from 'react';
import { Bell, MessageSquare, AlertTriangle, CheckCheck } from 'lucide-react';
import { authService } from '../../../services/authService';

function timeAgo(isoString) {
  if (!isoString) return '';
  const diff = Math.floor((Date.now() - new Date(isoString)) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function NotificationBell({ accentColor = 'primary', onNavigateMessages }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null);
  const panelRef = useRef(null);

  const fetchNotifications = () => {
    authService.getNotifications()
      .then((r) => setData(r.data?.data || {}))
      .catch(() => {});
  };

  useEffect(() => {
    fetchNotifications();
    const id = setInterval(fetchNotifications, 30000);
    return () => clearInterval(id);
  }, []);

  // Close on outside click
  useEffect(() => {
    const handler = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
    };
    if (open) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const totalCount = (data?.total_unread_messages || 0) + (data?.total_alerts || 0);
  const threads = data?.message_threads || [];
  const alerts = data?.proctor_alerts || [];

  const accentClass = {
    primary: 'text-primary-600',
    emerald: 'text-emerald-600',
  }[accentColor] || 'text-primary-600';

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`relative p-2 text-surface-400 hover:${accentClass} transition-colors`}
      >
        <Bell size={20} />
        {totalCount > 0 && (
          <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white">
            {totalCount > 9 ? '9+' : totalCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-surface-100 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-surface-100">
            <h4 className="font-semibold text-surface-900 text-sm">Notifications</h4>
            {totalCount > 0 && (
              <span className="text-xs bg-red-100 text-red-600 font-semibold px-2 py-0.5 rounded-full">
                {totalCount} new
              </span>
            )}
          </div>

          {totalCount === 0 ? (
            <div className="py-10 text-center text-surface-400 text-sm">
              No new notifications.
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              {/* Proctor alerts */}
              {alerts.map((a) => (
                <div key={a.session_id} className="flex gap-3 px-4 py-3 border-b border-surface-50 bg-red-50/50">
                  <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                    <AlertTriangle size={14} className="text-red-500" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-red-700">Proctor Alert</p>
                    <p className="text-xs text-surface-700 truncate">{a.student_name} — {a.test_title}</p>
                    <p className="text-xs text-red-500">{a.critical_violations} critical violation{a.critical_violations !== 1 ? 's' : ''}</p>
                  </div>
                </div>
              ))}

              {/* Message threads */}
              {threads.map((t) => (
                <div
                  key={t.thread_id}
                  className="flex gap-3 px-4 py-3 border-b border-surface-50 cursor-pointer hover:bg-surface-50 transition-colors"
                  onClick={() => {
                    onNavigateMessages?.();
                    setOpen(false);
                  }}
                >
                  <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
                    {t.other_photo ? (
                      <img src={t.other_photo} alt={t.other_name} className="w-full h-full rounded-full object-cover" />
                    ) : (
                      <MessageSquare size={14} className="text-primary-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-surface-800 truncate">{t.other_name}</p>
                      <span className="text-[10px] text-surface-400 flex-shrink-0 ml-1">{timeAgo(t.last_message_at)}</span>
                    </div>
                    <p className="text-xs text-surface-500 truncate">{t.preview}</p>
                    {t.unread_count > 0 && (
                      <span className="text-[10px] text-primary-600 font-semibold">{t.unread_count} unread</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-surface-100 px-4 py-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => { onNavigateMessages?.(); setOpen(false); }}
              className="text-xs text-primary-600 hover:text-primary-700 font-medium"
            >
              View All Messages
            </button>
            <button
              type="button"
              onClick={() => { fetchNotifications(); setOpen(false); }}
              className="text-xs text-surface-400 hover:text-surface-600 flex items-center gap-1"
            >
              <CheckCheck size={12} /> Refresh
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
