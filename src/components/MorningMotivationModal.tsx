import { useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  Sun,
  Sunset,
  Moon,
  X,
} from 'lucide-react';
import type { AiDailyCache, AiPreferences } from '../types/workspace';
import type { DayProgressStats } from '../utils/recurrenceEngine';
import { formatLongHeaderDate, getGreeting, parseLocalDate } from '../utils/taskLogic';

interface MorningMotivationModalProps {
  open: boolean;
  ownerName: string;
  todayStr: string;
  todayStats: DayProgressStats;
  yesterdayStats: DayProgressStats;
  topPendingTitle?: string;
  aiPrefs: AiPreferences;
  aiDailyCache: AiDailyCache | null;
  aiConfigured: boolean | null;
  onGenerateGreeting: () => Promise<void>;
  onDismiss: (hideForToday: boolean) => void;
  onOpenAiChat: () => void;
  onOpenSheet: () => void;
}

export function MorningMotivationModal({
  open,
  ownerName,
  todayStr,
  todayStats,
  yesterdayStats,
  topPendingTitle,
  aiPrefs,
  aiDailyCache,
  aiConfigured,
  onGenerateGreeting,
  onDismiss,
  onOpenAiChat,
  onOpenSheet,
}: MorningMotivationModalProps) {
  const [generating, setGenerating] = useState(false);
  const [hideToday, setHideToday] = useState(false);

  if (!open) return null;

  const hour = new Date().getHours();
  const greetingText = getGreeting(hour);
  const firstName = ownerName.trim().split(/\s+/)[0] || 'Champion';
  const dateObj = parseLocalDate(todayStr);
  const longDate = Number.isNaN(dateObj.getTime()) ? todayStr : formatLongHeaderDate(dateObj);
  const hasAiNote = aiDailyCache && aiDailyCache.date === todayStr;

  const TimeIcon = hour >= 5 && hour < 12 ? Sun : hour >= 12 && hour < 18 ? Sunset : Moon;

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      await onGenerateGreeting();
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="motivation-welcome-title"
      onClick={() => onDismiss(hideToday)}
    >
      <div
        className="animate-modal-in w-full max-w-lg rounded-3xl overflow-hidden bg-white dark:bg-[#0F172A] border border-slate-200/80 dark:border-slate-700/80 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Premium soft-blue hero band */}
        <div className="relative px-6 pt-6 pb-5 bg-gradient-to-br from-[#1D4ED8] via-[#2563EB] to-[#0EA5E9] text-white">
          <button
            type="button"
            onClick={() => onDismiss(hideToday)}
            aria-label="Close motivation greeting"
            className="absolute right-4 top-4 p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 text-xs font-medium text-blue-100 mb-2">
            <TimeIcon className="w-4 h-4" />
            <span>{longDate}</span>
          </div>

          <h2
            id="motivation-welcome-title"
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
          >
            {greetingText}, {firstName}!
          </h2>
          <p className="mt-1 text-sm text-blue-100/95">
            {todayStats.total === 0
              ? 'Aaj ka schedule clean hai — apna pehla priority task plan karte hain.'
              : `Aaj tumhare ${todayStats.total} tasks scheduled hain · ${todayStats.completed} already done.`}
          </p>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Quick stats strip from real Firestore records */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 py-3 px-2">
              <p className="font-display text-xl font-bold tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                {todayStats.pending}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Pending today</p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 py-3 px-2">
              <p className="font-display text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {yesterdayStats.total > 0 ? `${yesterdayStats.completionPercent}%` : '—'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Yesterday</p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 py-3 px-2">
              <p className="font-display text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {todayStats.completed}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Done today</p>
            </div>
          </div>

          {/* Real Nemotron Motivation Card */}
          <div className="rounded-2xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 border border-blue-200/80 dark:border-blue-800/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-[#93C5FD]">
                <Sparkles className="w-3.5 h-3.5" />
                Daily Coach Note · Nemotron 3 Ultra
              </span>
              {aiConfigured && aiPrefs.enabled && (
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generating}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] dark:text-[#93C5FD] hover:underline cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${generating ? 'animate-spin' : ''}`} />
                  {hasAiNote ? 'Refresh' : 'Generate'}
                </button>
              )}
            </div>

            {hasAiNote ? (
              <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                {aiDailyCache.greeting}
              </p>
            ) : (
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {topPendingTitle
                  ? `Aaj sabse pehle "${topPendingTitle}" par focus rakho. Ek strong start pura din smooth bana deta hai.`
                  : 'Apne aaj ke main tasks list me add karo aur ek chhote win se din start karo.'}
                {!aiConfigured && (
                  <span className="block mt-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                    Live AI note ke liye Settings → Secrets me <code className="font-mono">NVIDIA_API_KEY</code> add karein.
                  </span>
                )}
              </p>
            )}
          </div>

          {topPendingTitle && (
            <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 px-1">
              <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0" />
              <span className="truncate">
                First priority: <strong className="text-slate-900 dark:text-slate-100">{topPendingTitle}</strong>
              </span>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                onDismiss(hideToday);
                onOpenSheet();
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4" />
              <span>Start My Day</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                onDismiss(hideToday);
                onOpenAiChat();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              <MessageSquareText className="w-4 h-4 text-[#2563EB]" />
              <span>Chat with AI</span>
            </button>
          </div>

          <label className="flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={hideToday}
              onChange={(e) => setHideToday(e.target.checked)}
              className="accent-[#2563EB] w-3.5 h-3.5"
            />
            <span>Don&apos;t show this popup again today</span>
          </label>
        </div>
      </div>
    </div>
  );
}
