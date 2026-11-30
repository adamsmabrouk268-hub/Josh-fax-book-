import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightCircle,
  Crosshair,
  Droplets,
  ImagePlus,
  Layers,
  Loader2,
  Maximize2,
  RotateCcw,
  Send,
  TrendingUp,
  X,
} from 'lucide-react';
import type { JkChatMessage, JkSetupHandoff } from '../types/trading';
import { compressImageFile } from '../utils/imageUtils';
import {
  detectPairFromPrompt,
  parseJkAnalysisBlocks,
  parseTradeSetupFromText,
  type JkAnalysisBlockKey,
} from '../utils/jkSetupParser';
import { formatPriceByPair } from '../utils/tradingMath';
import type { LightboxImage } from './ImageLightbox';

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
  onCopySetupToLogTrade: (setup: JkSetupHandoff) => void;
  onOpenLightbox: (image: LightboxImage) => void;
  onClearHistory: () => Promise<void> | void;
}

const BLOCK_STYLES: Record<
  JkAnalysisBlockKey,
  {
    icon: React.ComponentType<{ className?: string }>;
    badgeClass: string;
  }
> = {
  structure: {
    icon: TrendingUp,
    badgeClass: 'bg-sky-500/12 border-sky-500/25 text-sky-300',
  },
  zones: {
    icon: Layers,
    badgeClass: 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300',
  },
  liquidity: {
    icon: Droplets,
    badgeClass: 'bg-amber-500/12 border-amber-500/25 text-amber-300',
  },
  execution: {
    icon: Crosshair,
    badgeClass: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
  },
};

export const JkAssistantTab: React.FC<JkAssistantTabProps> = ({
  messages,
  onSendMessage,
  onCopySetupToLogTrade,
  onOpenLightbox,
  onClearHistory,
}) => {
  const [inputText, setInputText] = useState<string>('');
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [sending, setSending] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const threadContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = threadContainerRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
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

  const submitPrompt = async () => {
    const finalText = inputText.trim();
    if (!finalText && !attachedImage) return;

    const detectedPair = detectPairFromPrompt(finalText) ?? 'Auto';
    const textToSend =
      finalText ||
      'Analyze this chart using Smart Money Concepts (Market Structure, Order Blocks, FVGs, Supply/Demand, Liquidity, and Entry/SL/TP).';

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
        pairContext: detectedPair,
        deepThinking: false,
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
    <div
      data-testid="jk-assistant-container"
      className="max-w-3xl mx-auto flex flex-col h-[calc(100dvh-13.25rem)] md:h-[calc(100dvh-9.5rem)]"
    >
      {/* Slim Gemini-Style Header */}
      <div className="flex items-center justify-between gap-3 px-1 pb-3 mb-2 border-b border-[#1E293B] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
          <h1 className="text-sm font-semibold text-white truncate">
            JK <span className="text-slate-500 font-normal">·</span>{' '}
            <span className="text-slate-300 font-medium">SMC Chart Analyst</span>
          </h1>
        </div>

        <button
          type="button"
          onClick={onClearHistory}
          disabled={sending || messages.length <= 1}
          data-testid="jk-new-chat-btn"
          aria-label="New chat"
          title="New Chat"
          className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-[#111827] border border-transparent hover:border-[#1E293B] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New Chat</span>
        </button>
      </div>

      {/* Spacious Scrollable Chat Stream */}
      <div
        ref={threadContainerRef}
        className="flex-1 overflow-y-auto space-y-4 pr-1 pb-4"
        data-testid="jk-chat-thread"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const isWelcome = msg.id.startsWith('jk-welcome');
          const resolvedPairBadge = isWelcome
            ? undefined
            : msg.pairContext && msg.pairContext !== 'All' && msg.pairContext !== 'Auto'
            ? msg.pairContext
            : detectPairFromPrompt(msg.text);
          const detectedSetup = !isUser
            ? parseTradeSetupFromText(msg.text, resolvedPairBadge || undefined)
            : null;
          const structuredAnalysis = !isUser ? parseJkAnalysisBlocks(msg.text) : null;

          return (
            <div
              key={msg.id}
              className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[94%] sm:max-w-[84%] rounded-2xl p-4 space-y-3 ${
                  isUser
                    ? 'bg-emerald-500/12 border border-emerald-500/30 text-slate-50'
                    : 'bg-[#111827] border border-[#1E293B] text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-200">
                    {isUser ? 'Josh' : 'JK'}
                  </span>
                  {resolvedPairBadge && (
                    <span className="px-1.5 py-0.5 rounded bg-[#090D16] border border-[#1E293B] text-[10px] font-mono text-emerald-300">
                      {resolvedPairBadge}
                    </span>
                  )}
                </div>

                {msg.imageDataUrl && (
                  <button
                    type="button"
                    data-testid="jk-chart-lightbox-trigger"
                    onClick={() =>
                      onOpenLightbox({
                        src: msg.imageDataUrl!,
                        title: `${resolvedPairBadge || 'Chart'} · JK Upload`,
                        subtitle: 'Tap + / − or double-click to inspect zones and liquidity',
                      })
                    }
                    aria-label="Open chart upload in full-screen lightbox"
                    className="group relative block w-full overflow-hidden rounded-xl border border-[#1E293B] bg-[#090D16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <img
                      src={msg.imageDataUrl}
                      alt="Attached trading chart"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-64 object-cover group-hover:scale-[1.01] transition-transform duration-150"
                    />
                    <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#090D16]/85 border border-[#1E293B] px-2 py-1 text-[10px] font-semibold text-slate-200">
                      <Maximize2 className="w-3 h-3 text-emerald-400" />
                      Zoom Chart
                    </span>
                  </button>
                )}

                {structuredAnalysis ? (
                  <div className="space-y-2.5" data-testid="jk-structured-analysis">
                    {structuredAnalysis.intro && (
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {structuredAnalysis.intro}
                      </p>
                    )}

                    <div className="grid grid-cols-1 gap-2.5">
                      {structuredAnalysis.blocks.map((block) => {
                        const meta = BLOCK_STYLES[block.key];
                        const Icon = meta.icon;
                        return (
                          <div
                            key={block.key}
                            data-testid={`jk-block-${block.key}`}
                            className="rounded-xl bg-[#090D16] border border-[#1E293B] p-3 space-y-1.5"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${meta.badgeClass}`}
                              >
                                <Icon className="w-3 h-3" />
                                {block.title}
                              </span>
                            </div>
                            <ul className="space-y-1 text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                              {block.items.map((line, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                  <span className="text-slate-500 select-none mt-0.5">•</span>
                                  <span className="font-sans tabular-nums break-words">
                                    {line}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                    {msg.text}
                  </p>
                )}

                {detectedSetup && (
                  <div className="pt-3 border-t border-[#1E293B] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="text-[11px] font-mono tabular-nums text-slate-300 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold border ${
                          detectedSetup.direction === 'Buy'
                            ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                            : 'bg-rose-500/12 border-rose-500/25 text-rose-300'
                        }`}
                      >
                        {detectedSetup.direction.toUpperCase()} {detectedSetup.pair}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#090D16] border border-[#1E293B] text-white">
                        E: {formatPriceByPair(detectedSetup.entryPrice, detectedSetup.pair)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-rose-500/10 border border-rose-500/20 text-rose-300">
                        SL: {formatPriceByPair(detectedSetup.stopLoss, detectedSetup.pair)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-300">
                        TP: {formatPriceByPair(detectedSetup.takeProfit, detectedSetup.pair)}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="copy-jk-setup-btn"
                      onClick={() => onCopySetupToLogTrade(detectedSetup)}
                      className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ArrowRightCircle className="w-4 h-4" />
                      Copy Setup to Log Trade
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-[#111827] border border-[#1E293B] px-4 py-3 flex items-center gap-2.5 text-xs text-slate-300">
              <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
              <span>JK is reading market structure, OB/FVG &amp; liquidity...</span>
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-2 rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2 text-xs text-rose-300 shrink-0"
        >
          {errorMsg}
        </div>
      )}

      {/* Clean Bottom Composer Bar */}
      <div className="rounded-2xl bg-[#111827] border border-[#1E293B] p-2 space-y-2 shrink-0">
        {attachedImage && (
          <div className="flex items-center gap-3 px-1.5 pt-1">
            <img
              src={attachedImage.dataUrl}
              alt="Pending chart attachment"
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-cover rounded-lg border border-[#1E293B]"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-emerald-400">Chart ready for JK</p>
              <p className="text-[11px] text-slate-400 truncate">
                Pair auto-detected · Tap Send for SMC breakdown
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              aria-label="Remove attached chart"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPrompt();
          }}
          className="flex items-center gap-2"
        >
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
            disabled={sending}
            data-testid="jk-upload-chart-btn"
            aria-label="Upload Chart"
            title="Upload Chart"
            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-[#090D16] border border-[#1E293B] text-xs font-semibold text-slate-200 hover:text-emerald-400 hover:border-emerald-500/40 transition-colors shrink-0"
          >
            <ImagePlus className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">Upload Chart</span>
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Upload a chart or ask JK..."
            aria-label="Message JK Assistant"
            disabled={sending}
            className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#090D16] border border-[#1E293B] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />

          <button
            type="submit"
            disabled={sending || (!inputText.trim() && !attachedImage)}
            aria-label="Send message to JK"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-40 transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
