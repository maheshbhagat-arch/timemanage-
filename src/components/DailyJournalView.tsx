import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Search, Sparkles } from 'lucide-react';
import {
  PENDING_REASON_OPTIONS,
  type JournalEntry,
  type PendingReason,
  type TaskOccurrence,
  type TaskTemplate,
} from '../types/workspace';
import { buildDailySheetRows } from '../utils/recurrenceEngine';

interface DailyJournalViewProps {
  todayStr: string;
  entries: JournalEntry[];
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  onSaveEntry: (entry: Omit<JournalEntry, 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onGenerateAiSummary: (entry: {
    localDate: string;
    achieved: string;
    pendingSummary: string;
    pendingReasons: PendingReason[];
    tomorrowFocus: string;
    completedTodayCount: number;
    pendingTodayCount: number;
  }) => Promise<string>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const MOODS = ['Calm', 'Focused', 'Energized', 'Tired', 'Stressed', 'Grateful'];

export function DailyJournalView({
  todayStr,
  entries,
  allTasks,
  allOccurrences,
  onSaveEntry,
  onGenerateAiSummary,
  onNotify,
}: DailyJournalViewProps) {
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [achieved, setAchieved] = useState('');
  const [pendingSummary, setPendingSummary] = useState('');
  const [pendingReasons, setPendingReasons] = useState<PendingReason[]>([]);
  const [tomorrowFocus, setTomorrowFocus] = useState('');
  const [energy, setEnergy] = useState<number>(3);
  const [focus, setFocus] = useState<number>(3);
  const [dayRating, setDayRating] = useState<number>(3);
  const [mood, setMood] = useState('');
  const [sleepQuality, setSleepQuality] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [saving, setSaving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [search, setSearch] = useState('');

  const currentEntry = useMemo(
    () => entries.find((e) => e.localDate === selectedDate) ?? null,
    [entries, selectedDate]
  );

  useEffect(() => {
    if (currentEntry) {
      setAchieved(currentEntry.achieved);
      setPendingSummary(currentEntry.pendingSummary);
      setPendingReasons(currentEntry.pendingReasons);
      setTomorrowFocus(currentEntry.tomorrowFocus);
      setEnergy(currentEntry.energy ?? 3);
      setFocus(currentEntry.focus ?? 3);
      setDayRating(currentEntry.dayRating ?? 3);
      setMood(currentEntry.mood ?? '');
      setSleepQuality(currentEntry.sleepQuality ?? '');
      setAiSummary(currentEntry.aiSummary ?? '');
      setStep(currentEntry.stepCompleted >= 3 ? 3 : ((Math.min(2, currentEntry.stepCompleted) + 1) as 1 | 2 | 3));
    } else {
      setAchieved('');
      setPendingSummary('');
      setPendingReasons([]);
      setTomorrowFocus('');
      setEnergy(3);
      setFocus(3);
      setDayRating(3);
      setMood('');
      setSleepQuality('');
      setAiSummary('');
      setStep(1);
    }
  }, [selectedDate, currentEntry]);

  const dateRows = useMemo(
    () => buildDailySheetRows(allTasks, allOccurrences, selectedDate, todayStr),
    [allTasks, allOccurrences, selectedDate, todayStr]
  );
  const completedRows = dateRows.filter((r) => r.status === 'completed');
  const pendingRows = dateRows.filter((r) => r.status === 'pending');

  const persist = async (completedSteps: number, overrideSummary?: string) => {
    setSaving(true);
    try {
      await onSaveEntry({
        localDate: selectedDate,
        achieved,
        pendingSummary,
        pendingReasons,
        tomorrowFocus,
        aiSummary: overrideSummary ?? aiSummary,
        energy,
        focus,
        dayRating,
        mood,
        sleepQuality,
        stepCompleted: completedSteps,
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleReason = (id: PendingReason) => {
    setPendingReasons((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSummarize = async () => {
    setSummarizing(true);
    try {
      const summary = await onGenerateAiSummary({
        localDate: selectedDate,
        achieved,
        pendingSummary,
        pendingReasons,
        tomorrowFocus,
        completedTodayCount: completedRows.length,
        pendingTodayCount: pendingRows.length,
      });
      setAiSummary(summary);
      await persist(3, summary);
      onNotify('success', 'AI reflection summary saved.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to generate AI summary.');
    } finally {
      setSummarizing(false);
    }
  };

  const filteredArchive = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) =>
      `${e.localDate} ${e.achieved} ${e.pendingSummary} ${e.tomorrowFocus} ${e.aiSummary || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [entries, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Daily Journal
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            3-question AI evening reflection — auto-saved to Firestore for each exact calendar date.
          </p>
        </div>

        <input
          type="date"
          aria-label="Select journal date"
          value={selectedDate}
          onChange={(e) => {
            if (e.target.value) setSelectedDate(e.target.value);
          }}
          className="px-3.5 py-2 rounded-xl text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 tabular-nums self-start sm:self-auto"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Guided 3-Question Conversation Card */}
        <section className="xl:col-span-8 rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          {/* Step indicators */}
          <div className="flex items-center gap-2">
            {([1, 2, 3] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStep(s)}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  step === s
                    ? 'bg-[#2563EB] text-white'
                    : (currentEntry?.stepCompleted ?? 0) >= s
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                }`}
              >
                Q{s}: {s === 1 ? 'Achieved' : s === 2 ? 'Pending' : 'Tomorrow'}
              </button>
            ))}
          </div>

          {/* Step 1 */}
          {step === 1 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 p-4 text-sm text-slate-900 dark:text-slate-100">
                <p className="font-semibold text-[#1D4ED8] dark:text-[#93C5FD] text-xs mb-1">
                  Question 1 of 3
                </p>
                Aaj tumne kya achieve kiya?
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  Completed tasks on {selectedDate}:{' '}
                  <strong>{completedRows.length}</strong>
                  {completedRows.length > 0
                    ? ` (${completedRows.slice(0, 4).map((r) => r.task.title).join(', ')})`
                    : ''}
                </p>
              </div>

              <textarea
                rows={4}
                value={achieved}
                onChange={(e) => setAchieved(e.target.value)}
                placeholder="Write freely in Hinglish, Hindi, or English..."
                className="w-full px-4 py-3 rounded-2xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 resize-none focus:border-[#2563EB] focus:outline-none"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    await persist(Math.max(1, currentEntry?.stepCompleted ?? 0));
                    onNotify('success', 'Answer 1 saved.');
                    setStep(2);
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                >
                  Save &amp; Next Question →
                </button>
              </div>
            </div>
          )}

          {/* Step 2 */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 p-4 text-sm text-slate-900 dark:text-slate-100">
                <p className="font-semibold text-[#1D4ED8] dark:text-[#93C5FD] text-xs mb-1">
                  Question 2 of 3
                </p>
                Kya pending reh gaya aur kyun?
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  Pending tasks on {selectedDate}: <strong>{pendingRows.length}</strong>
                  {pendingRows.length > 0
                    ? ` (${pendingRows.slice(0, 4).map((r) => r.task.title).join(', ')})`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {PENDING_REASON_OPTIONS.map((opt) => {
                  const active = pendingReasons.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleReason(opt.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        active
                          ? 'bg-[#2563EB] border-[#2563EB] text-white'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <textarea
                rows={4}
                value={pendingSummary}
                onChange={(e) => setPendingSummary(e.target.value)}
                placeholder="Any extra context on what stayed pending..."
                className="w-full px-4 py-3 rounded-2xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 resize-none focus:border-[#2563EB] focus:outline-none"
              />

              <div className="flex justify-between">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    await persist(Math.max(2, currentEntry?.stepCompleted ?? 0));
                    onNotify('success', 'Answer 2 saved.');
                    setStep(3);
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                >
                  Save &amp; Next Question →
                </button>
              </div>
            </div>
          )}

          {/* Step 3 */}
          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 p-4 text-sm text-slate-900 dark:text-slate-100">
                <p className="font-semibold text-[#1D4ED8] dark:text-[#93C5FD] text-xs mb-1">
                  Question 3 of 3
                </p>
                Kal tum kis cheez par focus karna chahte ho?
              </div>

              <textarea
                rows={4}
                value={tomorrowFocus}
                onChange={(e) => setTomorrowFocus(e.target.value)}
                placeholder="Write tomorrow's top priorities..."
                className="w-full px-4 py-3 rounded-2xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 resize-none focus:border-[#2563EB] focus:outline-none"
              />

              {/* Optional daily self-check metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                {[
                  { label: 'Energy (1–5)', val: energy, set: setEnergy },
                  { label: 'Focus (1–5)', val: focus, set: setFocus },
                  { label: 'Day Rating (1–5)', val: dayRating, set: setDayRating },
                ].map((m) => (
                  <div key={m.label}>
                    <span className="block text-slate-500 mb-1">
                      {m.label}: <strong className="text-slate-900 dark:text-slate-100">{m.val}</strong>
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={m.val}
                      onChange={(e) => m.set(Number(e.target.value))}
                      className="w-full accent-[#2563EB]"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="j-mood" className="block text-slate-500 mb-1">Mood (optional)</label>
                  <select
                    id="j-mood"
                    value={mood}
                    onChange={(e) => setMood(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="">Not set</option>
                    {MOODS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="j-sleep" className="block text-slate-500 mb-1">Sleep quality (optional)</label>
                  <input
                    id="j-sleep"
                    type="text"
                    value={sleepQuality}
                    onChange={(e) => setSleepQuality(e.target.value)}
                    placeholder="e.g., 7h, rested"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  ← Back
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      await persist(3);
                      onNotify('success', 'Daily journal saved permanently.');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Save Journal
                  </button>
                  <button
                    type="button"
                    disabled={summarizing}
                    onClick={handleSummarize}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-4 h-4" />
                    {summarizing ? 'Generating...' : 'AI Summary'}
                  </button>
                </div>
              </div>

              {aiSummary && (
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                  <p className="text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] mb-1">
                    Nemotron 3 Ultra Reflection Summary
                  </p>
                  {aiSummary}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Past Entries Searchable Sidebar */}
        <section className="xl:col-span-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#2563EB]" />
              Journal Archive ({entries.length})
            </h2>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search old entries..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 bg-transparent text-xs focus:outline-none"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[460px] overflow-y-auto">
            {filteredArchive.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">
                No journal entries saved yet.
              </p>
            ) : (
              filteredArchive.map((e) => (
                <button
                  key={e.localDate}
                  type="button"
                  onClick={() => setSelectedDate(e.localDate)}
                  className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer ${
                    e.localDate === selectedDate ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/25' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {e.localDate}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {e.stepCompleted}/3 answered
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {e.achieved || e.tomorrowFocus || 'Draft entry'}
                  </p>
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
