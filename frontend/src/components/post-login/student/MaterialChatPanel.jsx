import React, { useState, useRef, useEffect } from 'react';
import { X, Send, Loader2, Bot, User, Sparkles } from 'lucide-react';
import { materialsService } from '../../../services/materialsService';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { stripMarkdownLikeToPlain } from '../../../utils/plainText';

const SUGGESTED = [
  'Summarise this document',
  'What are the key points?',
  'What topics does this cover?',
  'Explain the main concept',
];

export default function MaterialChatPanel({ material, onClose }) {
  const [messages, setMessages] = useState([
    {
      id: 1,
      role: 'assistant',
      content: `Hi! I'm ARIA. Ask me anything about "${material.original_filename}" and I'll answer based on the document content.`,
      time: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = async (text = input) => {
    const q = text.trim();
    if (!q || loading) return;
    setInput('');

    const userMsg = { id: Date.now(), role: 'user', content: q, time: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await materialsService.askQuestion(material.id, q, history);
      const answer = res.data?.data?.answer || res.data?.answer || 'No answer returned.';
      const assistantMsg = { id: Date.now() + 1, role: 'assistant', content: answer, time: new Date() };
      setMessages(prev => [...prev, assistantMsg]);
      setHistory(prev => [...prev, { role: 'user', content: q }, { role: 'assistant', content: answer }]);
    } catch (err) {
      const msg = err?.response?.data?.error || 'Failed to get answer. Please try again.';
      toast.error(msg);
      setMessages(prev => [...prev, { id: Date.now() + 1, role: 'assistant', content: `Sorry, I encountered an error: ${msg}`, time: new Date() }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-y-0 right-0 w-full sm:w-[420px] bg-white shadow-2xl border-l border-surface-200 z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-surface-100 bg-surface-50">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-primary-600 flex items-center justify-center shrink-0">
            <Bot size={16} className="text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-black text-surface-900 italic">ARIA Document Q&A</p>
            <p className="text-xs text-surface-400 truncate">{material.original_filename}</p>
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-surface-200 text-surface-400 shrink-0">
          <X size={16} />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.map(msg => (
          <div key={msg.id} className={`flex gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
            <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${msg.role === 'user' ? 'bg-primary-600' : 'bg-surface-200'}`}>
              {msg.role === 'user' ? <User size={13} className="text-white" /> : <Bot size={13} className="text-surface-600" />}
            </div>
            <div className={`max-w-[80%] rounded-2xl px-3 py-2 ${msg.role === 'user' ? 'bg-primary-600 text-white rounded-tr-sm' : 'bg-surface-100 text-surface-900 rounded-tl-sm'}`}>
              <p className="text-sm whitespace-pre-wrap leading-relaxed">
                {msg.role === 'assistant' ? stripMarkdownLikeToPlain(msg.content) : msg.content}
              </p>
              <p className={`text-xs mt-1 ${msg.role === 'user' ? 'text-primary-200' : 'text-surface-400'}`}>
                {format(msg.time, 'HH:mm')}
              </p>
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-2">
            <div className="w-7 h-7 rounded-full bg-surface-200 flex items-center justify-center">
              <Bot size={13} className="text-surface-600" />
            </div>
            <div className="bg-surface-100 rounded-2xl rounded-tl-sm px-3 py-2">
              <div className="flex gap-1 items-center">
                {[0, 1, 2].map(i => (
                  <div key={i} className="w-2 h-2 rounded-full bg-surface-400 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Suggested questions */}
      {messages.length <= 1 && (
        <div className="px-4 py-2 border-t border-surface-100">
          <p className="text-xs text-surface-400 font-semibold mb-2">Suggested questions:</p>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED.map(s => (
              <button
                key={s}
                onClick={() => send(s)}
                className="px-3 py-1 text-xs font-semibold bg-primary-50 text-primary-700 rounded-full hover:bg-primary-100 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="px-4 py-3 border-t border-surface-100">
        <div className="flex gap-2">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
            placeholder="Ask about this document…"
            className="flex-1 px-4 py-2.5 text-sm border border-surface-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500"
            disabled={loading}
          />
          <button
            onClick={() => send()}
            disabled={!input.trim() || loading}
            className="p-2.5 bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-40 transition-colors"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}
