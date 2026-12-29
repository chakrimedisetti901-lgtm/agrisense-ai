import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquare, Send, Sparkles, X } from 'lucide-react';
import type { AdvisoryDetail, AdvisoryMessage } from '@shared/schemas';
import { api, ApiClientError } from '@/lib/api';
import { useToast } from './ToastContext';

interface FollowUpChatDrawerProps {
  open: boolean;
  onClose: () => void;
  advisory: AdvisoryDetail;
  onMessageAppended: (userMsg: AdvisoryMessage, assistantMsg: AdvisoryMessage) => void;
}

const QUICK_PROMPTS = [
  'Suggest organic substitutes I can prepare locally',
  'Calculate spray water & dosage for a smaller 0.5 acre plot',
  'What are the pre-harvest waiting periods (PHI)?',
  'When is the safest time to spray given the forecast?',
];

export function FollowUpChatDrawer({
  open,
  onClose,
  advisory,
  onMessageAppended,
}: FollowUpChatDrawerProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const { notify } = useToast();

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [advisory.messages.length, open]);

  if (!open) return null;

  async function handleSend(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 2 || sending) return;
    setError(null);
    setSending(true);
    try {
      const res = await api.sendFollowUp(advisory.id, trimmed);
      onMessageAppended(res.userMessage, res.assistantMessage);
      setInput('');
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Could not send question. Please try again.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend(input);
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-charcoal/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Follow-up advisory chat"
    >
      <div className="flex flex-col w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-forest text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageSquare className="h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">Follow-Up Assistant</h2>
              <p className="text-xs text-forest-100 truncate">
                {advisory.crop_name} · {advisory.severity_level} severity
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat drawer"
            className="rounded-lg p-2 hover:bg-white/15 transition-colors touch-target flex items-center justify-center"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50">
          {advisory.messages.length === 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-4 text-sm text-slate-700 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-forest">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Grounded in your active {advisory.crop_name} report</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ask clarifying questions about organic substitutes, exact spray tank volume for smaller plots, weather timing, or pre-harvest safety intervals.
              </p>
            </div>
          )}

          {advisory.messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    isUser
                      ? 'bg-forest text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-charcoal rounded-bl-sm shadow-sm'
                  }`}
                >
                  {msg.content.replace(/\*\*/g, '')}
                  <p className={`text-[10px] mt-1.5 ${isUser ? 'text-forest-100' : 'text-slate-400'}`}>
                    {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl bg-white border border-slate-200 px-4 py-3 text-xs text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-forest" aria-hidden="true" />
                Thinking with your field context…
              </div>
            </div>
          )}
        </div>

        {/* Quick prompts */}
        <div className="px-4 pt-3 pb-2 bg-white border-t border-slate-100">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => void handleSend(q)}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 hover:bg-forest-50 hover:border-forest-200 hover:text-forest px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Composer */}
        <div className="p-4 pt-2 bg-white">
          {error && <p className="text-xs text-alertred-700 mb-2">{error}</p>}
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              maxLength={1000}
              placeholder="Ask about organic alternatives, dosage, or safety intervals…"
              className="field-input resize-none py-2.5 flex-1"
            />
            <button
              type="button"
              onClick={() => void handleSend(input)}
              disabled={sending || input.trim().length < 2}
              aria-label="Send message"
              className="btn-primary !px-3.5 shrink-0"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
