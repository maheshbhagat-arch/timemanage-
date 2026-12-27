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
import type { TaskList, TaskOccurrence, TaskTemplate } from '../types/workspace';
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
}

export function AnalyticsView({
  lists,
  allTasks,
  allOccurrences,
  todayStr,
}: AnalyticsViewProps) {
  const [listFilter, setListFilter] = useState<string>('all');
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90 | 'custom'>(7);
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

  const startDate =
    rangeDays === 'custom' ? customStart : addDaysToDateString(todayStr, -(rangeDays - 1));
  const endDate = rangeDays === 'custom' ? customEnd : todayStr;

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

  const selectedListObj = lists.find((l) => l.listId === listFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real productivity trends computed directly from your Firestore occurrences.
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

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            {([7, 30, 90, 'custom'] as const).map((r) => (
              <button
                key={String(r)}
                type="button"
                onClick={() => setRangeDays(r)}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
                  rangeDays === r
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {r === 'custom' ? 'Custom' : `${r}d`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {rangeDays === 'custom' && (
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
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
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

      {/* Row 2: Weekly % & Monthly 30-day trend */}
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
