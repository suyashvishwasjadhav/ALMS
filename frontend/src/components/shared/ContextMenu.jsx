import React, { useEffect, useRef } from 'react';

export function ContextMenu({ x, y, items, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  // Clamp menu to viewport
  const style = {
    top: Math.min(y, window.innerHeight - 200),
    left: Math.min(x, window.innerWidth - 180),
  };

  return (
    <div
      ref={ref}
      className="fixed z-50 bg-white rounded-xl shadow-xl border border-surface-200 py-1 min-w-[160px]"
      style={style}
    >
      {items.map((item) => (
        <button
          key={item.label}
          onClick={() => { item.onClick(); onClose(); }}
          disabled={item.disabled}
          className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2 transition-colors ${
            item.danger
              ? 'text-red-600 hover:bg-red-50'
              : 'text-surface-700 hover:bg-primary-50 hover:text-primary-600'
          } disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          {item.icon && <item.icon size={14} />}
          {item.label}
        </button>
      ))}
    </div>
  );
}
