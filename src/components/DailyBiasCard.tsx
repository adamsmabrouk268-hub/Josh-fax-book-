import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Compass,
  TrendingDown,
  TrendingUp,
  Minus,
} from 'lucide-react';
import type { DailyBiasDirection, DailyBiasNote } from '../types/trading';

interface DailyBiasCardProps {
  todayDateKey: string;
  note: DailyBiasNote;
  onSaveNote: (next: DailyBiasNote) => Promise<void> | void;
}

const BIAS_OPTIONS: Array<{
  value: DailyBiasDirection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  activeClass: string;
}> = [
  {
    value: 'Bullish',
    label: 'Bullish',
    icon: TrendingUp,
    activeClass: 'bg-emerald-500 text-slate-950',
  },
  {
    value: 'Bearish',
    label: 'Bearish',
    icon: TrendingDown,
    activeClass: 'bg-rose-500 text-white',
  },
  {
    value: 'Neutral',
    label: 'Neutral',
    icon: Minus,
    activeClass: 'bg-slate-200 text-slate-950',
  },
];

export const DailyBiasCard: React.FC<DailyBiasCardProps> = ({
  todayDateKey,
  note,
  onSaveNote,
}) => {
  const [open, setOpen] = useState(false);
  const [bias, setBias] = useState<DailyBiasDirection>(note.bias);
  const [htfNotes, setHtfNotes] = useState<string>(note.htfNotes);
  const [newsReminders, setNewsReminders] = useState<string>(note.newsReminders);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setBias(note.bias);
    setHtfNotes(note.htfNotes);
    setNewsReminders(note.newsReminders);
  }, [note]);

  const hasContent = Boolean(note.htfNotes.trim() || note.newsReminders.trim());

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveNote({
      dateKey: todayDateKey,
      bias,
      htfNotes: htfNotes.trim().slice(0, 1000),
      newsReminders: newsReminders.trim().slice(0, 600),
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2000);
  };

  const biasBadgeClass =
    note.bias === 'Bullish'
      ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-300'
      : note.bias === 'Bearish'
      ? 'bg-rose-500/12 border-rose-500/30 text-rose-300'
      : 'bg-slate-800/80 border-[#1E293B] text-slate-300';

  return (
    <section
      aria-label="Today's HTF Bias and News Reminder"
      data-testid="daily-bias-card"
      className="rounded-2xl bg-[#111827] border border-[#1E293B] overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        data-testid="daily-bias-toggle"
        className="w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-800/35 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <Compass className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-semibold text-white">
                Today&apos;s HTF Bias &amp; News Reminder
              </span>
              <span
                data-testid="daily-bias-badge"
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${biasBadgeClass}`}
              >
                {note.bias}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {hasContent
                ? [note.newsReminders.trim(), note.htfNotes.trim()].filter(Boolean).join(' · ')
                : `Jot your ${todayDateKey} HTF narrative & high-impact EAT news before London/NY open`}
            </p>
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {open && (
        <form
          onSubmit={handleSave}
          data-testid="daily-bias-form"
          className="px-4 pb-4 pt-3 border-t border-[#1E293B] space-y-3"
        >
          {/* Bias Direction Selector */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-medium text-slate-400">
              Daily HTF Bias (<span className="font-mono tabular-nums">{todayDateKey}</span> EAT)
            </span>
            <div className="flex items-center gap-1.5">
              {BIAS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = bias === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setBias(opt.value)}
                    className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      active
                        ? opt.activeClass
                        : 'bg-[#090D16] border border-[#1E293B] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="daily-htf-notes"
                className="block text-xs font-medium text-slate-400 mb-1"
              >
                HTF Bias &amp; Key POIs
              </label>
              <textarea
                id="daily-htf-notes"
                rows={2}
                maxLength={1000}
                value={htfNotes}
                onChange={(e) => setHtfNotes(e.target.value)}
                placeholder="XAUUSD H4 bullish above 2640 demand, wait for Asian low sweep..."
                className="w-full rounded-xl bg-[#090D16] border border-[#1E293B] p-2.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="daily-news-reminders"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-400 mb-1"
              >
                <CalendarClock className="w-3.5 h-3.5 text-amber-400" />
                High-Impact News (EAT)
              </label>
              <textarea
                id="daily-news-reminders"
                rows={2}
                maxLength={600}
                value={newsReminders}
                onChange={(e) => setNewsReminders(e.target.value)}
                placeholder="15:30 EAT USD CPI · 17:00 EAT FOMC Member Speech — pause 15m prior"
                className="w-full rounded-xl bg-[#090D16] border border-[#1E293B] p-2.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-emerald-400 font-medium">
              {savedToast ? 'Daily plan saved' : ''}
            </span>
            <button
              type="submit"
              data-testid="save-daily-bias-btn"
              className="min-h-[38px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Save Daily Plan
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
