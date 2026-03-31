import React, { useState, useRef, useEffect } from "react";
import { Bot, X, Send, Minimize2, Settings2, Loader2, Plus, Minus, Search, FileText } from "lucide-react";
import { dashboardService } from "../../../services/dashboardService";
import { format } from "date-fns";

export default function AdminChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 1,
      role: 'assistant',
      content: "Hi! I'm ARIA, your ALMS assistant. Ask me anything about managing your organisation, checking stats, or type 'help' to see what I can do.",
      time: new Date()
    }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  
  const endOfMessagesRef = useRef(null);
  
  // Auto-scroll to bottom of chat
  useEffect(() => {
    if (isOpen) {
      endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSend = async (textToPulse = input) => {
    if (!textToPulse.trim() || loading) return;
    
    const userMsg = {
      id: Date.now(),
      role: 'user',
      content: textToPulse.trim(),
      time: new Date()
    };
    
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await dashboardService.sendChatbotMessage(userMsg.content, history);
      
      if (res.data?.success) {
        const botMsg = {
          id: Date.now() + 1,
          role: 'assistant',
          content: res.data.data.reply,
          time: new Date()
        };
        
        setMessages(prev => [...prev, botMsg]);
        setHistory(prev => [
          ...prev, 
          { role: 'user', content: userMsg.content },
          { role: 'assistant', content: botMsg.content }
        ]);
      } else {
        throw new Error(res.data?.message || "Failed to get response");
      }
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message || "An error occurred.";
      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        role: 'assistant',
        content: `Sorry, ${errorMsg}`,
        time: new Date(),
        isError: true
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearHistory = () => {
    setMessages([{
      id: Date.now(),
      role: 'assistant',
      content: "Hi! I'm ARIA. How can I help you today?",
      time: new Date()
    }]);
    setHistory([]);
  };

  const suggestedPrompts = [
    "How do I add students?",
    "What is AI proctoring?",
    "How do courses work?"
  ];

  /* Collapsed Button State */
  if (!isOpen) {
    return (
      <div className="fixed bottom-6 right-6 z-50 group">
        {/* Tooltip */}
        <div className="absolute top-0 right-full mr-4 bg-surface-900 text-white text-xs font-bold px-3 py-1.5 rounded-lg opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-xl pointer-events-none whitespace-nowrap">
          Ask ARIA
          <div className="absolute top-1/2 -right-1 transform -translate-y-1/2 w-2 h-2 bg-surface-900 rotate-45"></div>
        </div>
        
        {/* Floating Action Button */}
        <button
          onClick={() => setIsOpen(true)}
          className="w-14 h-14 bg-primary-600 rounded-full flex items-center justify-center text-white shadow-[0_8px_30px_rgb(0,0,0,0.12)] hover:bg-primary-700 hover:scale-105 transition-all duration-300 relative focus:outline-none focus:ring-4 focus:ring-primary-100"
        >
          <Bot size={28} />
          {/* Subtle pulse ring */}
          <span className="absolute inset-0 rounded-full border-2 border-primary-400 opacity-50 animate-ping" style={{ animationDuration: '3s' }}></span>
        </button>
      </div>
    );
  }

  /* Expanded Chat State */
  return (
    <div className="fixed bottom-6 right-6 z-50 w-[380px] h-[520px] bg-white rounded-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.3)] border border-surface-200 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-8 duration-300">
      
      {/* Header */}
      <div className="h-16 bg-primary-600 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
            <Bot size={20} className="text-white" />
          </div>
          <div>
            <h3 className="text-white font-bold leading-none mb-1">ARIA Assistant</h3>
            <div className="flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse"></span>
              <span className="text-primary-100 text-xs font-medium uppercase tracking-wider">Online</span>
            </div>
          </div>
        </div>
        <div className="flex items-center space-x-1">
          <button onClick={clearHistory} className="p-2 text-primary-100 hover:bg-white/20 hover:text-white rounded-lg transition-colors" title="Clear chat">
             <Settings2 size={18} />
          </button>
          <button onClick={() => setIsOpen(false)} className="p-2 text-primary-100 hover:bg-white/20 hover:text-white rounded-lg transition-colors">
            <Minimize2 size={18} />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 bg-surface-50 scrollbar-hide flex flex-col space-y-4">
        
        {/* Suggested Prompts (only if history is empty and just 1 msg) */}
        {messages.length === 1 && (
           <div className="flex flex-col space-y-2 mt-2 mb-4">
              <p className="text-xs text-surface-500 font-bold uppercase px-2 tracking-wide">Suggested themes</p>
              <div className="flex flex-wrap gap-2">
                 {suggestedPrompts.map((p, i) => (
                    <button 
                      key={i} 
                      onClick={() => handleSend(p)}
                      className="text-xs bg-white border border-surface-200 text-surface-600 px-3 py-1.5 rounded-full hover:bg-primary-50 hover:text-primary-600 hover:border-primary-200 transition-colors text-left"
                    >
                      {p}
                    </button>
                 ))}
              </div>
           </div>
        )}

        {/* Existing Messages */}
        {messages.map((msg, i) => {
          const isUser = msg.role === 'user';
          return (
            <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'} group`}>
              {!isUser && (
                <div className="w-7 h-7 rounded-full bg-primary-100 flex items-center justify-center shrink-0 mr-2 self-end mb-4 border border-primary-200">
                  <Bot size={14} className="text-primary-600" />
                </div>
              )}
              <div className="max-w-[80%] flex flex-col">
                <div 
                  className={`
                    px-4 py-2.5 shadow-sm text-sm leading-relaxed whitespace-pre-wrap
                    ${isUser 
                      ? 'bg-primary-600 text-white rounded-2xl rounded-tr-sm border border-primary-700' 
                      : `bg-white text-surface-800 rounded-2xl rounded-tl-sm border border-surface-200 ${msg.isError ? 'border-red-200 bg-red-50 text-red-800' : ''}`}
                  `}
                >
                  {msg.content}
                </div>
                <span className={`text-[10px] font-medium text-surface-400 mt-1 opacity-0 group-hover:opacity-100 transition-opacity ${isUser ? 'text-right' : 'text-left ml-2'}`}>
                  {format(msg.time, 'HH:mm')}
                </span>
              </div>
            </div>
          );
        })}

        {/* Loading Indicator */}
        {loading && (
          <div className="flex justify-start">
            <div className="w-7 h-7 rounded-full bg-primary-100 flex items-center justify-center shrink-0 mr-2 self-end mb-4 border border-primary-200">
              <Bot size={14} className="text-primary-600" />
            </div>
            <div className="bg-white border border-surface-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm flex items-center space-x-1.5">
              <div className="w-1.5 h-1.5 bg-surface-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
              <div className="w-1.5 h-1.5 bg-surface-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
              <div className="w-1.5 h-1.5 bg-surface-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            </div>
          </div>
        )}
        <div ref={endOfMessagesRef} />
      </div>

      {/* Input Area */}
      <div className="p-3 bg-white border-t border-surface-200 shrink-0">
        <label className="relative flex items-center">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
            placeholder="Ask ARIA a question..."
            rows={1}
            className={`
              w-full bg-surface-50 border border-surface-200 rounded-xl py-3 pl-4 pr-12 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all resize-none shadow-inner
              ${loading ? 'opacity-50 cursor-not-allowed text-surface-400' : 'text-surface-900'}
            `}
            style={{ minHeight: '44px', maxHeight: '120px' }}
          />
          <button 
            onClick={() => handleSend(input)}
            disabled={!input.trim() || loading}
            className={`
              absolute right-2 p-2 rounded-lg flex items-center justify-center transition-all
              ${!input.trim() || loading 
                ? 'text-surface-300 bg-transparent cursor-not-allowed' 
                : 'text-white bg-primary-600 hover:bg-primary-700 shadow-sm'}
            `}
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </label>
      </div>

    </div>
  );
}
