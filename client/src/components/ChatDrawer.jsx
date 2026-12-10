import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { socket } from '../socket';
import { useAuth } from '../context/AuthContext';

function mergeMessages(existing, incoming) {
  const byId = new Map(existing.map((m) => [m.id, m]));
  incoming.forEach((m) => byId.set(m.id, m));
  return [...byId.values()].sort((a, b) => new Date(a.sent_at) - new Date(b.sent_at));
}

export default function ChatDrawer({ isOpen, onClose, rideId, partnerId, partnerName, rideLabel }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!isOpen || !rideId || !partnerId || !user?.id) return;

    let cancelled = false;
    setMessages([]);
    setError('');
    setLoading(true);

    api.get(`/chat/${rideId}/messages?partner_id=${partnerId}`)
      .then((res) => {
        if (!cancelled) setMessages((prev) => mergeMessages(prev, res.data?.messages || []));
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Failed to load messages.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const handleNewMessage = (msg) => {
      if (msg.ride_id !== rideId) return;
      const belongs =
        (msg.sender_id === user.id && msg.receiver_id === partnerId) ||
        (msg.sender_id === partnerId && msg.receiver_id === user.id);
      if (!belongs) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };

    const handleReconnect = () => {
      api.get(`/chat/${rideId}/messages?partner_id=${partnerId}`)
        .then((res) => {
          if (!cancelled) setMessages((prev) => mergeMessages(prev, res.data?.messages || []));
        })
        .catch(() => {});
    };

    socket.on('new_message', handleNewMessage);
    socket.io.on('reconnect', handleReconnect);

    return () => {
      cancelled = true;
      socket.off('new_message', handleNewMessage);
      socket.io.off('reconnect', handleReconnect);
    };
  }, [isOpen, rideId, partnerId, user?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!isOpen) return null;

  const handleSend = async (e) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || sending) return;

    setSending(true);
    setError('');
    try {
      const res = await api.post(`/chat/${rideId}/messages`, {
        receiver_id: partnerId,
        content
      });
      const saved = res.data?.message;
      if (saved) {
        setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      }
      setText('');
    } catch (err) {
      setError(err.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const formatTime = (iso) =>
    new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/40 flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface h-full flex flex-col border-l border-outline shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="p-4 border-b border-outline flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-title text-title-md text-on-surface">{partnerName || 'Campus Peer'}</h2>
              <span className="px-2 py-0.5 rounded-full bg-primary-container text-on-primary-container font-label text-label-sm">
                Pre-departure
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">{rideLabel || 'Campus Commute'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="w-9 h-9 rounded-full border border-outline flex items-center justify-center text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </header>

        {error && (
          <div className="mx-4 mt-3 rounded-md bg-error-container border border-error/20 p-2.5 text-on-error-container font-body text-body-sm">
            {error}
          </div>
        )}

        <div className="flex-1 p-4 overflow-y-auto flex flex-col gap-3 bg-surface-subtle">
          {loading ? (
            <p className="text-center font-body text-body-sm text-on-surface-variant py-8">Loading messages...</p>
          ) : messages.length === 0 ? (
            <div className="text-center py-10">
              <span className="material-symbols-outlined text-[28px] text-on-surface-muted" aria-hidden="true">chat_bubble</span>
              <p className="font-body text-body-sm text-on-surface-variant mt-2">
                No messages yet. Coordinate exact pickup gate or landmarks before departure.
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const isMine = m.sender_id === user?.id;
              return (
                <div
                  key={m.id}
                  className={`max-w-[80%] rounded-lg p-3 ${
                    isMine
                      ? 'self-end bg-primary text-on-primary'
                      : 'self-start bg-surface border border-outline text-on-surface'
                  }`}
                >
                  <p className="font-body text-body-md break-words">{m.content}</p>
                  <span
                    className={`block mt-1 font-body text-body-sm tabular-nums ${
                      isMine ? 'text-on-primary/80 text-right' : 'text-on-surface-muted'
                    }`}
                  >
                    {formatTime(m.sent_at)}
                  </span>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSend} className="p-3 border-t border-outline bg-surface flex items-center gap-2">
          <input
            type="text"
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Message ${partnerName || 'peer'} (1–1000 chars)...`}
            className="flex-1 rounded-md border border-outline bg-surface px-3.5 py-2 text-body-md text-on-surface focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="px-4 py-2 rounded-md bg-primary text-on-primary hover:bg-primary-hover font-label text-label-md disabled:opacity-50"
          >
            {sending ? '...' : 'Send'}
          </button>
        </form>
      </div>
    </div>
  );
}
