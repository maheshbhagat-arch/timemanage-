import { useMemo } from 'react';
import { BookOpen, CheckCircle2, Compass, Target, Timer } from 'lucide-react';
import type { DateFormatOption } from '../types';
import type {
  FocusSession,
  JournalEntry,
  PersonalGoal,
  TaskOccurrence,
  TaskTemplate,
} from '../types/workspace';
import { formatAbsoluteDate } from '../utils/taskLogic';

interface JourneyViewProps {
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  journalEntries: JournalEntry[];
  focusSessions: FocusSession[];
  goals: PersonalGoal[];
  dateFormat: DateFormatOption;
}

export function JourneyView({
  allTasks,
  allOccurrences,
  journalEntries,
  focusSessions,
  goals,
  dateFormat,
}: JourneyViewProps) {
  const stats = useMemo(() => {
    const completedOccs = allOccurrences.filter((o) => o.status === 'completed');
    const totalFocusMinutes = focusSessions
      .filter((s) => s.mode === 'focus')
      .reduce((sum, s) => sum + s.actualMinutes, 0);
    const completedGoals = goals.filter((g) => g.status === 'completed').length;

    const candidateDates: string[] = [];
    for (const t of allTasks) {
      if (t.startDate) candidateDates.push(t.startDate);
    }
    for (const o of allOccurrences) {
      if (o.scheduledDate) candidateDates.push(o.scheduledDate);
    }
    for (const j of journalEntries) {
      if (j.localDate) candidateDates.push(j.localDate);
    }
    for (const s of focusSessions) {
      if (s.localDate) candidateDates.push(s.localDate);
    }
    candidateDates.sort();

    // Group completions by month (YYYY-MM)
    const monthCounts = new Map<string, { completed: number; focusMins: number; journals: number }>();
    for (const o of completedOccs) {
      const m = o.scheduledDate.slice(0, 7);
      if (!m) continue;
      const cur = monthCounts.get(m) ?? { completed: 0, focusMins: 0, journals: 0 };
      cur.completed += 1;
      monthCounts.set(m, cur);
    }
    for (const s of focusSessions) {
      if (s.mode !== 'focus' || !s.localDate) continue;
      const m = s.localDate.slice(0, 7);
      const cur = monthCounts.get(m) ?? { completed: 0, focusMins: 0, journals: 0 };
      cur.focusMins += s.actualMinutes;
      monthCounts.set(m, cur);
    }
    for (const j of journalEntries) {
      const m = j.localDate.slice(0, 7);
      const cur = monthCounts.get(m) ?? { completed: 0, focusMins: 0, journals: 0 };
      cur.journals += 1;
      monthCounts.set(m, cur);
    }

    const monthlyTimeline = Array.from(monthCounts.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, data]) => ({ month, ...data }));

    return {
      firstDate: candidateDates[0] || '',
      totalTasks: allTasks.filter((t) => !t.isDeleted).length,
      totalCompleted: completedOccs.length,
      totalFocusHours: (totalFocusMinutes / 60).toFixed(1),
      totalFocusMinutes,
      totalJournals: journalEntries.length,
      completedGoals,
      totalGoals: goals.length,
      monthlyTimeline,
    };
  }, [allTasks, allOccurrences, journalEntries, focusSessions, goals]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          My Journey
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Long-term record of your real progress across tasks, focus sessions, reflections, and goals.
          {stats.firstDate ? ` Tracking since ${formatAbsoluteDate(stats.firstDate, dateFormat)}.` : ''}
        </p>
      </div>

      {/* Real lifetime summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
            <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />
            <span>Tasks completed</span>
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalCompleted}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {stats.totalTasks} active templates
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
            <Timer className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Focus logged</span>
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalFocusHours}h
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {stats.totalFocusMinutes} total minutes
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
            <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Journal entries</span>
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {stats.totalJournals}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            Saved evening reviews
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-2">
            <Target className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Goals achieved</span>
          </div>
          <p className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {stats.completedGoals}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            of {stats.totalGoals} tracked
          </p>
        </div>
      </div>

      {/* Monthly Timeline */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Month-by-month archive
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Computed live from your permanent Firestore records — zero estimated numbers.
          </p>
        </div>

        {stats.monthlyTimeline.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Compass className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Your timeline starts with today&apos;s first win
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Complete tasks, log focus sessions, or write a daily journal entry to build your archive.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stats.monthlyTimeline.map((row) => (
              <div
                key={row.month}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
              >
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {row.month}
                </span>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>
                    <strong className="text-slate-900 dark:text-slate-100">{row.completed}</strong> tasks done
                  </span>
                  <span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {(row.focusMins / 60).toFixed(1)}h
                    </strong>{' '}
                    focus
                  </span>
                  <span>
                    <strong className="text-slate-900 dark:text-slate-100">{row.journals}</strong> journal logs
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
