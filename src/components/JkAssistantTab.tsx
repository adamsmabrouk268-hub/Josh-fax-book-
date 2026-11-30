import React, { useEffect, useRef, useState } from 'react';
import {
  BrainCircuit,
  ImagePlus,
  Loader2,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { JkChatMessage } from '../types/trading';
import { compressImageFile } from '../utils/imageUtils';

interface JkAssistantTabProps {
  messages: JkChatMessage[];
  onSendMessage: (payload: {
    text: string;
    imageDataUrl?: string;
    imageBase64?: string;
    mimeType?: string;
    pairContext: string;
    deepThinking: boolean;
  }) => Promise<void>;
  onClearHistory: () => Promise<void> | void;
}

const PAIRS = ['XAUUSD', 'BTC', 'EURUSD', 'GBPUSD', 'All'] as const;

const QUICK_PROMPTS = [
  'Analyze Asian High/Low sweep & London Killzone bias',
  'Map H4 Demand & Supply zones with unmitigated FVGs',
  'Where is the liquidity pool & invalidation on this chart?',
];

export const JkAssistantTab: React.FC<JkAssistantTabProps> = ({
  messages,
  onSendMessage,
  onClearHistory,
}) => {
  const [pairContext, setPairContext] = useState<string>('XAUUSD');
  const [deepThinking, setDeepThinking] = useState<boolean>(true);
  const [inputText, setInputText] = useState<string>('');
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [sending, setSending] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleAttachImage = async (file: File) => {
    setErrorMsg(null);
    try {
      const compressed = await compressImageFile(file, 1400, 300000);
      setAttachedImage(compressed);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to attach chart image.');
    }
  };

  const submitPrompt = async (customText?: string) => {
    const finalText = (customText ?? inputText).trim();
    if (!finalText && !attachedImage) return;

    const textToSend =
      finalText || `Analyze this ${pairContext} chart using Smart Money Concepts.`;

    setErrorMsg(null);
    setSending(true);
    const pendingImage = attachedImage;
    setInputText('');
    setAttachedImage(null);

    try {
      await onSendMessage({
        text: textToSend,
        imageDataUrl: pendingImage?.dataUrl,
        imageBase64: pendingImage?.base64,
        mimeType: pendingImage?.mimeType,
        pairContext,
        deepThinking,
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'JK could not analyze that right now. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100dvh-13rem)] sm:h-[calc(100dvh-13.5rem)]">
      {/* JK Controls Header */}
      <div className="rounded-2xl bg-[#111827] border border-slate-800/80 p-3.5 mb-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {PAIRS.map((p) => {
            const active = pairContext === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => setPairContext(p)}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#090E1A] text-slate-300 border border-slate-800 hover:border-slate-700'
                }`}
              >
                {p}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={deepThinking}
            onClick={() => setDeepThinking((prev) => !prev)}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              deepThinking
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-[#090E1A] border-slate-800 text-slate-400'
            }`}
          >
            <BrainCircuit className="w-3.5 h-3.5" />
            Deep Thinking
          </button>

          {messages.length > 1 && (
            <button
              type="button"
              onClick={onClearHistory}
              aria-label="Clear JK chat history"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg bg-[#090E1A] border border-slate-800 text-slate-400 hover:text-rose-400 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Chat Thread */}
      <div
        className="flex-1 overflow-y-auto space-y-3 pr-1 pb-3"
        data-testid="jk-chat-thread"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[90%] sm:max-w-[78%] rounded-2xl p-4 space-y-2.5 ${
                  isUser
                    ? 'bg-emerald-500/15 border border-emerald-500/30 text-slate-50'
                    : 'bg-[#111827] border border-slate-800/80 text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-300">
                    {isUser ? 'Josh' : 'JK · SMC Analyst'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {msg.pairContext && msg.pairContext !== 'All' && (
                      <span>{msg.pairContext}</span>
                    )}
                    {!isUser && msg.thinkingUsed && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400">Deep Analysis</span>
                      </>
                    )}
                  </div>
                </div>

                {msg.imageDataUrl && (
                  <img
                    src={msg.imageDataUrl}
                    alt="Attached trading chart"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-60 object-cover rounded-xl border border-slate-800 bg-slate-900"
                  />
                )}

                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                  {msg.text}
                </p>
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-[#111827] border border-slate-800/80 px-4 py-3 flex items-center gap-2.5 text-xs text-slate-300">
              <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
              <span>
                {deepThinking
                  ? 'JK is mapping market structure, OB/FVG & liquidity pools...'
                  : 'JK is analyzing...'}
              </span>
            </div>
          </div>
        )}

        <div ref={threadEndRef} />
      </div>

      {/* Quick Prompts */}
      {messages.length <= 2 && (
        <div className="flex items-center gap-2 overflow-x-auto py-2 shrink-0">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={sending}
              onClick={() => submitPrompt(prompt)}
              className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#111827] border border-slate-800 text-xs text-slate-300 hover:border-emerald-500/50 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mb-2 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300 flex items-center justify-between gap-2 shrink-0"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss JK error"
            className="p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitPrompt();
        }}
        className="rounded-2xl bg-[#111827] border border-slate-800 p-2.5 space-y-2 shrink-0"
      >
        {attachedImage && (
          <div className="flex items-center gap-2.5 px-1.5 pt-1">
            <img
              src={attachedImage.dataUrl}
              alt="Chart screenshot ready to send"
              referrerPolicy="no-referrer"
              className="w-14 h-14 object-cover rounded-lg border border-slate-700"
            />
            <span className="text-xs text-slate-300 flex-1 truncate">
              Chart screenshot attached
            </span>
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              aria-label="Remove attached chart"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleAttachImage(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach chart screenshot"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#090E1A] border border-slate-800 text-slate-300 hover:text-emerald-400 hover:border-slate-700 transition-colors shrink-0"
          >
            <ImagePlus className="w-5 h-5" />
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={`Ask JK about ${pairContext} setup...`}
            aria-label="Message JK Assistant"
            className="flex-1 min-h-[44px] rounded-xl bg-[#090E1A] border border-slate-800 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />

          <button
            type="submit"
            disabled={sending || (!inputText.trim() && !attachedImage)}
            aria-label="Send message to JK"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors disabled:opacity-40 shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
