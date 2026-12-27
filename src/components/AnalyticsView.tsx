import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  PENDING_REASON_OPTIONS,
  type FocusSession,
  type JournalEntry,
  type PersonalGoal,
  type TaskList,
  type TaskOccurrence,
  type TaskTemplate,
} from '../types/workspace';
import {
  buildDailySheetRows,
  computeDayStats,
  computeRangeSeries,
  findFrequentlyMissedTasks,
} from '../utils/recurrenceEngine';
import { addDaysToDateString } from '../utils/taskLogic';
import { ListProgressWidget } from './ListProgressWidget';

interface AnalyticsViewProps {
  lists: TaskList[];
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  todayStr: string;
  focusSessions?: FocusSession[];
  journalEntries?: JournalEntry[];
  goals?: PersonalGoal[];
}

type RangeOption = 7 | 30 | 60 | 90 | 180 | 365 | 'all' | 'custom';

export function AnalyticsView({
  lists,
  allTasks,
  allOccurrences,
  todayStr,
  focusSessions = [],
  journalEntries = [],
  goals = [],
}: AnalyticsViewProps) {
  const [listFilter, setListFilter] = useState<string>('all');
  const [rangeOption, setRangeOption] = useState<RangeOption>(7);
  const [customStart, setCustomStart] = useState(addDaysToDateString(todayStr, -13));
  const [customEnd, setCustomEnd] = useState(todayStr);

  const filteredTasks = useMemo(
    () => (listFilter === 'all' ? allTasks : allTasks.filter((t) => t.listId === listFilter)),
    [allTasks, listFilter]
  );

  const filteredOccs = useMemo(
    () => (listFilter === 'all' ? allOccurrences : allOccurrences.filter((o) => o.listId === listFilter)),
    [allOccurrences, listFilter]
  );

  const earliestDate = useMemo(() => {
    const dates: string[] = [];
    for (const o of allOccurrences) if (o.scheduledDate) dates.push(o.scheduledDate);
    for (const t of allTasks) if (t.startDate) dates.push(t.startDate);
    for (const j of journalEntries) if (j.localDate) dates.push(j.localDate);
    for (const s of focusSessions) if (s.localDate) dates.push(s.localDate);
    dates.sort();
    return dates[0] || addDaysToDateString(todayStr, -29);
  }, [allOccurrences, allTasks, journalEntries, focusSessions, todayStr]);

  const startDate =
    rangeOption === 'custom'
      ? customStart
      : rangeOption === 'all'
        ? earliestDate
        : addDaysToDateString(todayStr, -(rangeOption - 1));
  const endDate = rangeOption === 'custom' ? customEnd : todayStr;

  const series = useMemo(
    () => computeRangeSeries(filteredTasks, filteredOccs, startDate, endDate, todayStr),
    [filteredTasks, filteredOccs, startDate, endDate, todayStr]
  );

  const weeklySeries = useMemo(
    () =>
      computeRangeSeries(
        filteredTasks,
        filteredOccs,
        addDaysToDateString(todayStr, -6),
        todayStr,
        todayStr
      ),
    [filteredTasks, filteredOccs, todayStr]
  );

  const monthlySeries = useMemo(
    () =>
      computeRangeSeries(
        filteredTasks,
        filteredOccs,
        addDaysToDateString(todayStr, -29),
        todayStr,
        todayStr
      ),
    [filteredTasks, filteredOccs, todayStr]
  );

  const todayStats = useMemo(
    () => computeDayStats(buildDailySheetRows(filteredTasks, filteredOccs, todayStr, todayStr)),
    [filteredTasks, filteredOccs, todayStr]
  );

  const missed = useMemo(
    () => findFrequentlyMissedTasks(filteredTasks, filteredOccs, todayStr, 14).slice(0, 6),
    [filteredTasks, filteredOccs, todayStr]
  );

  // Separate Focus Hours series inside active range
  const focusSeries = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const s of focusSessions) {
      if (s.mode !== 'focus' || s.localDate < startDate || s.localDate > endDate) continue;
      byDate.set(s.localDate, (byDate.get(s.localDate) ?? 0) + s.actualMinutes);
    }
    return series.map((day) => ({
      label: day.label,
      minutes: byDate.get(day.date) ?? 0,
    }));
  }, [focusSessions, startDate, endDate, series]);

  // Separate Journal Consistency (keeps no-entry days distinct from zero rating!)
  const journalMap = useMemo(
    () => new Map(journalEntries.map((j) => [j.localDate, j])),
    [journalEntries]
  );
  const journalStats = useMemo(() => {
    const recent14 = Array.from({ length: 14 }, (_, i) => addDaysToDateString(todayStr, -(13 - i)));
    const logged = recent14.filter((d) => journalMap.has(d)).length;
    const ratedEntries = journalEntries.filter(
      (j) => j.localDate >= startDate && j.localDate <= endDate && typeof j.dayRating === 'number'
    );
    const avgRating =
      ratedEntries.length > 0
        ? (
            ratedEntries.reduce((sum, j) => sum + (j.dayRating ?? 0), 0) / ratedEntries.length
          ).toFixed(1)
        : null;
    return {
      recent14,
      logged,
      avgRating,
      ratedCount: ratedEntries.length,
    };
  }, [journalMap, journalEntries, startDate, endDate, todayStr]);

  // Pending Reasons breakdown from real occurrences + journal logs
  const pendingReasonData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of filteredOccs) {
      if (o.scheduledDate < startDate || o.scheduledDate > endDate) continue;
      if (o.pendingReason) counts.set(o.pendingReason, (counts.get(o.pendingReason) ?? 0) + 1);
    }
    for (const j of journalEntries) {
      if (j.localDate < startDate || j.localDate > endDate) continue;
      for (const r of j.pendingReasons) {
        counts.set(r, (counts.get(r) ?? 0) + 1);
      }
    }
    return PENDING_REASON_OPTIONS.map((opt) => ({
      label: opt.label,
      count: counts.get(opt.id) ?? 0,
    })).filter((x) => x.count > 0);
  }, [filteredOccs, journalEntries, startDate, endDate]);

  const selectedListObj = lists.find((l) => l.listId === listFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real productivity trends computed directly from your Firestore records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter analytics by task list"
            value={listFilter}
            onChange={(e) => setListFilter(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
          >
            <option value="all">All task lists</option>
            {lists.map((l) => (
              <option key={l.listId} value={l.listId}>
                {l.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 overflow-x-auto">
            {([7, 30, 60, 90, 180, 365, 'all', 'custom'] as const).map((r) => (
              <button
                key={String(r)}
                type="button"
                onClick={() => setRangeOption(r)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                  rangeOption === r
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {r === 'custom' ? 'Custom' : r === 'all' ? 'All Time' : `${r}d`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {rangeOption === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 p-4 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
          <div>
            <label htmlFor="an-start" className="block text-xs text-slate-500 mb-1">Start date</label>
            <input
              id="an-start"
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="an-end" className="block text-xs text-slate-500 mb-1">End date</label>
            <input
              id="an-end"
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
            />
          </div>
        </div>
      )}

      {/* Row 1: Daily donut + Completed vs Pending bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4">
          <ListProgressWidget
            title={selectedListObj ? selectedListObj.name : 'All lists today'}
            subtitle={`Daily progress · ${todayStr}`}
            stats={todayStats}
            graphStyle="donut"
            colorTheme={selectedListObj?.displaySettings.colorTheme || 'blue'}
          />
        </div>

        <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Completed vs pending vs skipped
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 tabular-nums">
            {startDate} to {endDate}
          </p>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="completed" name="Completed" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="skipped" name="Skipped" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Weekly % & 30-day trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Weekly completion rate (%)
          </h2>
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklySeries} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }} />
                <Bar dataKey="completionPercent" name="Completion %" fill="#059669" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            30-day productivity trend (%)
          </h2>
          <div className="h-[210px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} interval={4} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="completionPercent"
                  name="Completion %"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fill="#2563EB"
                  fillOpacity={0.14}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Focus Minutes & Journal Consistency */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Focus minutes logged
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 tabular-nums">
            Total in range: {focusSeries.reduce((s, d) => s + d.minutes, 0)} min
          </p>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={focusSeries} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }} />
                <Bar dataKey="minutes" name="Focus min" fill="#4F46E5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daily journal consistency (last 14 days)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Blank squares indicate no entry written (not zero score).
              </p>
            </div>
            <span className="text-xs font-semibold tabular-nums text-[#2563EB] dark:text-[#60A5FA] whitespace-nowrap">
              {journalStats.logged}/14 logged
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {journalStats.recent14.map((d) => {
              const entry = journalMap.get(d);
              return (
                <div
                  key={d}
                  title={entry ? `${d}: Rated ${entry.dayRating ?? '—'}/5` : `${d}: No entry`}
                  className={`rounded-lg py-2.5 text-center border text-[11px] font-mono tabular-nums ${
                    entry
                      ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 border-[#2563EB]/40 text-[#1D4ED8] dark:text-[#93C5FD] font-semibold'
                      : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800 text-slate-400'
                  }`}
                >
                  {d.slice(8, 10)}
                </div>
              );
            })}
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            Average day rating in range:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {journalStats.avgRating ? `${journalStats.avgRating}/5 (${journalStats.ratedCount} logs)` : 'No rated entries'}
            </strong>
          </p>
        </div>
      </div>

      {/* Row 4: Pending Reasons & Goal Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Pending task reasons
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Aggregated from task sheets and daily journal reflections in range.
          </p>
          {pendingReasonData.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              No pending reasons tagged in this date range yet.
            </p>
          ) : (
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pendingReasonData} layout="vertical" margin={{ top: 4, right: 16, left: 16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis type="category" dataKey="label" width={120} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <Tooltip contentStyle={{ backgroundColor: '#0F172A', border: 'none', borderRadius: '8px', color: '#F8FAFC', fontSize: '12px' }} />
                  <Bar dataKey="count" name="Occurrences" fill="#D97706" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Goal progress overview
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live progress calculated from milestone checklists.
            </p>
          </div>
          {goals.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              Add a goal in the Goals page to track long-term progress here.
            </p>
          ) : (
            <div className="space-y-3">
              {goals.slice(0, 6).map((g) => (
                <div key={g.goalId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {g.title}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {g.progressPercent}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2563EB] transition-all"
                      style={{ width: `${g.progressPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Frequently missed tasks */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
          Tasks frequently remaining incomplete (last 14 days)
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          Use this to tune schedules or adjust task difficulty.
        </p>
        {missed.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No missed recurring tasks detected over the last 14 days.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {missed.map((item) => (
              <div key={item.task.taskId} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {item.task.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Completed {item.completedCount}/{item.scheduledCount} · Skipped {item.skippedCount}
                  </p>
                </div>
                <span className="text-xs font-semibold text-red-600 dark:text-red-400 tabular-nums whitespace-nowrap">
                  {item.missRate}% missed
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
