import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MessageSquare, Plus, Search, Send, X } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import toast from 'react-hot-toast';

import { messagingService } from '../../../services/messagingService';
import { useMessaging } from '../../../hooks/useMessaging';
import { useAuthStore } from '../../../store/authStore';
import { useMessagingStore } from '../../../store/messagingStore';

const ROLE_STYLES = {
  admin: 'bg-purple-100 text-purple-700',
  guide: 'bg-blue-100 text-blue-700',
  student: 'bg-emerald-100 text-emerald-700',
};

function initials(name) {
  return String(name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

function Avatar({ name, photo }) {
  if (photo) return <img src={photo} alt={name} className="w-9 h-9 rounded-full object-cover" />;
  return <div className="w-9 h-9 rounded-full bg-surface-200 text-surface-700 flex items-center justify-center text-xs font-bold">{initials(name)}</div>;
}

function NewMessageModal({ onClose, onCreated }) {
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    messagingService.getContacts().then((res) => {
      const data = res.data?.data ?? res.data;
      setContacts(data.contacts || []);
    }).catch(() => toast.error('Failed to load contacts.')).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) =>
      c.full_name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q)
    );
  }, [contacts, search]);

  const submit = async () => {
    if (!recipientId || !message.trim()) return;
    setSending(true);
    try {
      const res = await messagingService.startConversation(recipientId, message.trim());
      const data = res.data?.data ?? res.data;
      onCreated(data.thread_id);
      onClose();
    } catch {
      // handled by interceptor
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl">
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <h3 className="font-bold">New Message</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-surface-100"><X size={16} /></button>
        </div>
        <div className="p-5 space-y-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-3 text-surface-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search contacts..."
              className="w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm" />
          </div>
          <select value={recipientId} onChange={(e) => setRecipientId(e.target.value)} className="w-full border rounded-xl px-3 py-2.5 text-sm">
            <option value="">Select recipient</option>
            {filtered.map((c) => (
              <option key={c.id} value={c.id}>{c.full_name} ({c.email}) - {c.role}</option>
            ))}
          </select>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={5000}
            placeholder="Type your message..." className="w-full border rounded-xl px-3 py-2.5 text-sm resize-none" />
          <div className="flex justify-end">
            <button disabled={sending || loading || !recipientId || !message.trim()} onClick={submit}
              className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-semibold disabled:opacity-40">
              {sending ? 'Sending...' : 'Send'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MessagingPanel() {
  const currentUser = useAuthStore((s) => s.user);
  const threads = useMessagingStore((s) => s.threads);
  const setThreads = useMessagingStore((s) => s.setThreads);
  const setTotalUnread = useMessagingStore((s) => s.setTotalUnread);
  const activeThreadId = useMessagingStore((s) => s.activeThreadId);
  const setActiveThread = useMessagingStore((s) => s.setActiveThread);
  const markThreadReadStore = useMessagingStore((s) => s.markThreadRead);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [typingBy, setTypingBy] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const endRef = useRef(null);

  const activeThread = threads.find((t) => t.thread_id === activeThreadId) || null;

  const loadInbox = async () => {
    const res = await messagingService.getInbox();
    const data = res.data?.data ?? res.data;
    setThreads(data.threads || []);
    setTotalUnread(data.total_unread || 0);
    if (!activeThreadId && data.threads?.length) setActiveThread(data.threads[0].thread_id);
  };

  useEffect(() => {
    loadInbox().catch(() => {}).finally(() => setLoading(false));
  }, []);

  const loadThread = async (threadId) => {
    const res = await messagingService.getThreadMessages(threadId);
    const data = res.data?.data ?? res.data;
    setMessages(data.messages || []);
    setActiveThread(threadId);
    markThreadReadStore(threadId);
  };

  useEffect(() => {
    if (activeThreadId) loadThread(activeThreadId).catch(() => {});
  }, [activeThreadId]);

  const onNewMessage = (message) => {
    setThreads(
      [...threads].map((t) => (
        t.thread_id === message.thread_id
          ? { ...t, last_message_preview: message.content?.slice(0, 200), last_message_at: message.sent_at }
          : t
      ))
    );
    if (message.thread_id === activeThreadId) {
      setMessages((prev) => [...prev, { ...message, is_mine: String(message.sender_id) === String(currentUser?.id) }]);
      if (String(message.sender_id) !== String(currentUser?.id)) {
        markThreadReadStore(activeThreadId);
      }
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else {
      loadInbox().catch(() => {});
    }
  };

  const onTyping = (data) => {
    if (activeThread && String(activeThread.other_user.id) === String(data.sender_id)) {
      setTypingBy(data.sender_name || 'Someone');
      setTimeout(() => setTypingBy(''), 3000);
    }
  };

  const { sendMessage, sendTyping, markRead } = useMessaging(onNewMessage, onTyping);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) =>
      t.other_user?.full_name?.toLowerCase().includes(q) ||
      t.other_user?.email?.toLowerCase().includes(q)
    );
  }, [threads, search]);

  const handleSend = () => {
    if (!activeThread || !draft.trim()) return;
    const ok = sendMessage(activeThread.other_user.id, draft.trim());
    if (!ok) toast.error('Realtime socket not connected, retry.');
    setDraft('');
  };

  return (
    <div className="h-[calc(100vh-140px)] bg-white rounded-2xl border border-surface-200 overflow-hidden grid grid-cols-[320px_1fr]">
      <div className="border-r border-surface-200 flex flex-col">
        <div className="p-3 space-y-2 border-b border-surface-100">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-3 text-surface-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..."
              className="w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm" />
          </div>
          <button onClick={() => setShowNewModal(true)} className="w-full py-2.5 rounded-xl bg-primary-600 text-white text-sm font-semibold flex items-center justify-center gap-2">
            <Plus size={14} /> New Message
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="h-full flex items-center justify-center text-surface-400"><Loader2 className="animate-spin" size={20} /></div>
          ) : filteredThreads.map((t) => {
            const active = t.thread_id === activeThreadId;
            return (
              <button key={t.thread_id} onClick={() => { setActiveThread(t.thread_id); markRead(t.thread_id); }}
                className={`w-full text-left px-3 py-3 border-l-4 ${active ? 'bg-primary-50 border-primary-600' : 'border-transparent hover:bg-surface-50'}`}>
                <div className="flex gap-2">
                  <Avatar name={t.other_user.full_name} photo={t.other_user.profile_photo_url} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`truncate text-sm ${t.unread_count ? 'font-bold' : 'font-semibold'}`}>{t.other_user.full_name}</p>
                      <span className="text-[11px] text-surface-400 whitespace-nowrap">{formatDistanceToNow(new Date(t.last_message_at), { addSuffix: true })}</span>
                    </div>
                    <p className="truncate text-xs text-surface-500">{t.other_user.email}</p>
                    <div className="flex items-center justify-between mt-1">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${ROLE_STYLES[t.other_user.role] || 'bg-surface-100 text-surface-600'}`}>{t.other_user.role}</span>
                      {t.unread_count > 0 && <span className="text-[10px] min-w-5 h-5 px-1 rounded-full bg-red-500 text-white flex items-center justify-center">{t.unread_count > 99 ? '99+' : t.unread_count}</span>}
                    </div>
                    <p className="truncate text-xs text-surface-500 mt-1">{t.last_message_preview}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col">
        {!activeThread ? (
          <div className="h-full flex flex-col items-center justify-center text-surface-400">
            <MessageSquare size={28} />
            <p className="mt-2 text-sm">Select a thread to start chatting</p>
          </div>
        ) : (
          <>
            <div className="px-4 py-3 border-b border-surface-100 flex items-center gap-3">
              <Avatar name={activeThread.other_user.full_name} photo={activeThread.other_user.profile_photo_url} />
              <div className="min-w-0">
                <p className="font-semibold text-sm truncate">{activeThread.other_user.full_name}</p>
                <p className="text-xs text-surface-500 truncate">{activeThread.other_user.email}</p>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ml-auto ${ROLE_STYLES[activeThread.other_user.role] || 'bg-surface-100 text-surface-600'}`}>{activeThread.other_user.role}</span>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-surface-50">
              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.is_mine ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[72%] px-3 py-2 rounded-2xl text-sm ${m.is_mine ? 'bg-primary-600 text-white rounded-br-sm' : 'bg-white border border-surface-200 rounded-bl-sm'}`}>
                    <p className="whitespace-pre-wrap">{m.content}</p>
                    <p className={`text-[10px] mt-1 ${m.is_mine ? 'text-primary-100' : 'text-surface-400'}`}>{formatDistanceToNow(new Date(m.sent_at), { addSuffix: true })}</p>
                  </div>
                </div>
              ))}
              {typingBy && <p className="text-xs text-surface-400">{typingBy} is typing...</p>}
              <div ref={endRef} />
            </div>
            <div className="p-3 border-t border-surface-100">
              <div className="flex gap-2">
                <textarea
                  value={draft}
                  rows={1}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    sendTyping(activeThread.other_user.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder="Type a message..."
                  className="flex-1 resize-none border rounded-xl px-3 py-2 text-sm"
                />
                <button onClick={handleSend} disabled={!draft.trim()} className="px-3 rounded-xl bg-primary-600 text-white disabled:opacity-40">
                  <Send size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
      {showNewModal && (
        <NewMessageModal
          onClose={() => setShowNewModal(false)}
          onCreated={(threadId) => {
            loadInbox().then(() => setActiveThread(threadId)).catch(() => {});
          }}
        />
      )}
    </div>
  );
}
