import { useCallback, useEffect, useRef } from 'react';
import { useAuthStore } from '../store/authStore';
import { useMessagingStore } from '../store/messagingStore';

export function useMessaging(onNewMessage, onTyping) {
  const ws = useRef(null);
  const reconnectTimer = useRef(null);
  const accessToken = useAuthStore((s) => s.accessToken);
  const currentUserId = useAuthStore((s) => s.user?.id);

  const connect = useCallback(() => {
    if (!accessToken) return;
    const base = import.meta.env.VITE_SOCKET_URL || 'http://localhost:8000';
    const socketUrl = `${base.replace('http', 'ws')}/ws/messaging/?token=${accessToken}`;
    ws.current = new WebSocket(socketUrl);

    ws.current.onopen = () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    };

    ws.current.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === 'new_message' || data.type === 'message_sent') {
        const msg = data.message;
        if (onNewMessage) onNewMessage(msg, data.type);
        if (String(msg?.sender_id) !== String(currentUserId)) {
          useMessagingStore.getState().incrementUnread();
        }
      }
      if (data.type === 'typing' && onTyping) onTyping(data);
      if (data.type === 'marked_read' && data.thread_id) {
        useMessagingStore.getState().markThreadRead(data.thread_id);
      }
    };

    ws.current.onclose = (e) => {
      if (e.code !== 1000 && e.code !== 4001) {
        reconnectTimer.current = setTimeout(connect, 3000);
      }
    };
  }, [accessToken, currentUserId, onNewMessage, onTyping]);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      ws.current?.close(1000, 'Component unmounted');
    };
  }, [connect]);

  const sendMessage = useCallback((recipientId, content) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type: 'send_message', recipient_id: recipientId, content }));
      return true;
    }
    return false;
  }, []);

  const sendTyping = useCallback((recipientId) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type: 'typing', recipient_id: recipientId }));
    }
  }, []);

  const markRead = useCallback((threadId) => {
    if (ws.current?.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type: 'mark_read', thread_id: threadId }));
    }
  }, []);

  return { sendMessage, sendTyping, markRead, isConnected: ws.current?.readyState === WebSocket.OPEN };
}
