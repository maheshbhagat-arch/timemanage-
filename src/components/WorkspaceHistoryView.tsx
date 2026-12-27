import { useMemo, useState } from 'react';
import {
  Download,
  FileText,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { DateFormatOption, TimeFormatOption } from '../types';
import type {
  DailySheetRow,
  TaskList,
  TaskOccurrence,
  TaskTemplate,
} from '../types/workspace';
import { buildDailySheetRows, computeDayStats } from '../utils/recurrenceEngine';
import { exportRowsToCsv, exportRowsToPdf } from '../utils/exporters';
import {
  addDaysToDateString,
  formatAbsoluteDate,
  formatTimestampDisplay,
} from '../utils/taskLogic';

interface WorkspaceHistoryViewProps {
  lists: TaskList[];
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  todayStr: string;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  onRestoreTask: (task: TaskTemplate) => Promise<void>;
  onPermanentDeleteTask: (task: TaskTemplate) => void;
  onOpenSheetAtDate: (dateStr: string, listId?: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

type RangePreset = 'yesterday' | '7d' | '30d' | '90d' | 'custom' | 'all';
type StatusTab = 'all' | 'completed' | 'pending' | 'overdue' | 'skipped';

export function WorkspaceHistoryView({
  lists,
  allTasks,
  allOccurrences,
  todayStr,
  dateFormat,
  timeFormat,
  onRestoreTask,
  onPermanentDeleteTask,
  onOpenSheetAtDate,
  onNotify,
}: WorkspaceHistoryViewProps) {
  const [section, setSection] = useState<'records' | 'trash'>('records');
  const [range, setRange] = useState<RangePreset>('7d');
  const [statusFilter, setStatusFilter] = useState<StatusTab>('all');
  const [listFilter, setListFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [customStart, setCustomStart] = useState(addDaysToDateString(todayStr, -14));
  const [customEnd, setCustomEnd] = useState(todayStr);

  const listMap = useMemo(() => new Map(lists.map((l) => [l.listId, l])), [lists]);

  const filteredTasks = useMemo(
    () => (listFilter === 'all' ? allTasks : allTasks.filter((t) => t.listId === listFilter)),
    [allTasks, listFilter]
  );
  const filteredOccs = useMemo(
    () => (listFilter === 'all' ? allOccurrences : allOccurrences.filter((o) => o.listId === listFilter)),
    [allOccurrences, listFilter]
  );

  const trashedTasks = useMemo(
    () => allTasks.filter((t) => t.isDeleted).sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0)),
    [allTasks]
  );

  const dateRange = useMemo(() => {
    if (range === 'yesterday') {
      const y = addDaysToDateString(todayStr, -1);
      return { start: y, end: y };
    }
    if (range === '7d') return { start: addDaysToDateString(todayStr, -6), end: todayStr };
    if (range === '30d') return { start: addDaysToDateString(todayStr, -29), end: todayStr };
    if (range === '90d') return { start: addDaysToDateString(todayStr, -89), end: todayStr };
    if (range === 'custom') return { start: customStart, end: customEnd };
    // 'all': start from earliest task startDate or occurrence date (capped to 180 days back)
    const earliestCandidates = [
      ...filteredTasks.map((t) => t.startDate).filter(Boolean),
      ...filteredOccs.map((o) => o.scheduledDate).filter(Boolean),
    ].sort();
    const minCap = addDaysToDateString(todayStr, -180);
    const earliest = earliestCandidates[0] && earliestCandidates[0] > minCap
      ? earliestCandidates[0]
      : addDaysToDateString(todayStr, -29);
    return { start: earliest, end: todayStr };
  }, [range, todayStr, customStart, customEnd, filteredTasks, filteredOccs]);

  const historicalRows = useMemo<DailySheetRow[]>(() => {
    const q = search.trim().toLowerCase();
    const rows: DailySheetRow[] = [];
    let cursor = dateRange.end;
    let guard = 0;

    while (cursor >= dateRange.start && guard < 185) {
      const dayRows = buildDailySheetRows(filteredTasks, filteredOccs, cursor, todayStr);
      for (const r of dayRows) {
        if (statusFilter === 'completed' && r.status !== 'completed') continue;
        if (statusFilter === 'pending' && r.status !== 'pending') continue;
        if (statusFilter === 'skipped' && r.status !== 'skipped') continue;
        if (statusFilter === 'overdue' && !r.isOverdue) continue;
        if (q) {
          const listName = listMap.get(r.task.listId)?.name || '';
          const hay = `${r.task.title} ${r.task.category} ${listName} ${r.occurrence?.completionNote || ''}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        rows.push(r);
      }
      cursor = addDaysToDateString(cursor, -1);
      guard += 1;
    }
    return rows;
  }, [dateRange, filteredTasks, filteredOccs, todayStr, statusFilter, search, listMap]);

  const summaryStats = useMemo(() => computeDayStats(historicalRows), [historicalRows]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Task History
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Past records are preserved permanently — even if tasks are edited or archived.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSection('records')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
              section === 'records'
                ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Records
          </button>
          <button
            type="button"
            onClick={() => setSection('trash')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
              section === 'trash'
                ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Recently Deleted ({trashedTasks.length})
          </button>
        </div>
      </div>

      {section === 'records' ? (
        <>
          {/* Filters */}
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'yesterday', label: 'Yesterday' },
                    { id: '7d', label: 'Last 7d' },
                    { id: '30d', label: 'Last 30d' },
                    { id: '90d', label: 'Last 90d' },
                    { id: 'all', label: 'All' },
                    { id: 'custom', label: 'Custom' },
                  ] as Array<{ id: RangePreset; label: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setRange(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                      range === p.id
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    exportRowsToCsv('history', `${dateRange.start}-to-${dateRange.end}`, historicalRows);
                    onNotify('success', 'Exported history CSV.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportRowsToPdf('Task History', `${dateRange.start} to ${dateRange.end}`, historicalRows);
                    onNotify('success', 'Exported history PDF.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" /> PDF
                </button>
              </div>
            </div>

            {range === 'custom' && (
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <input
                  type="date"
                  aria-label="Custom start date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  aria-label="Custom end date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  placeholder="Filter by title, note, list..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="flex-1 bg-transparent text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter history by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusTab)}
                className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="all">All statuses</option>
                <option value="completed">Completed</option>
                <option value="pending">Pending</option>
                <option value="overdue">Overdue</option>
                <option value="skipped">Skipped</option>
              </select>
              <select
                aria-label="Filter history by list"
                value={listFilter}
                onChange={(e) => setListFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <option value="all">All task lists</option>
                {lists.map((l) => (
                  <option key={l.listId} value={l.listId}>{l.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Summary bar */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-400 px-1 tabular-nums">
            <span><strong className="text-slate-900 dark:text-slate-100">{summaryStats.total}</strong> records</span>
            <span><strong className="text-emerald-600 dark:text-emerald-400">{summaryStats.completed}</strong> completed</span>
            <span><strong className="text-slate-900 dark:text-slate-100">{summaryStats.pending}</strong> pending</span>
            <span><strong className="text-red-600 dark:text-red-400">{summaryStats.overdue}</strong> overdue</span>
            <span><strong className="text-amber-600 dark:text-amber-400">{summaryStats.skipped}</strong> skipped</span>
            <span>Rate: <strong className="text-[#2563EB] dark:text-[#60A5FA]">{summaryStats.completionPercent}%</strong></span>
          </div>

          {/* Records Table */}
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-4 pr-3 whitespace-nowrap">DATE</th>
                    <th className="py-2.5 px-3">TASK NAME</th>
                    <th className="py-2.5 px-3 hidden sm:table-cell">LIST</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">STATUS</th>
                    <th className="py-2.5 pl-3 pr-4 hidden md:table-cell whitespace-nowrap">COMPLETED AT</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {historicalRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                        No historical records match these filters.
                      </td>
                    </tr>
                  ) : (
                    historicalRows.slice(0, 200).map((row) => {
                      const list = listMap.get(row.task.listId);
                      const statusLabel = row.isOverdue ? 'Overdue' : row.status;
                      const statusTone =
                        row.status === 'completed'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : row.status === 'skipped'
                            ? 'text-amber-600 dark:text-amber-400'
                            : row.isOverdue
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-slate-600 dark:text-slate-400';

                      return (
                        <tr
                          key={`${row.task.taskId}-${row.scheduledDate}`}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 text-sm"
                        >
                          <td className="py-3 pl-4 pr-3 text-xs tabular-nums whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenSheetAtDate(row.scheduledDate, row.task.listId)}
                              className="text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                            >
                              {formatAbsoluteDate(row.scheduledDate, dateFormat)}
                            </button>
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {row.task.title}
                            </p>
                            {row.occurrence?.completionNote && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Note: {row.occurrence.completionNote}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 hidden sm:table-cell text-xs text-slate-500 dark:text-slate-400">
                            {list?.name || 'List'}
                          </td>
                          <td className={`py-3 px-3 text-xs font-medium capitalize whitespace-nowrap ${statusTone}`}>
                            {statusLabel}
                          </td>
                          <td className="py-3 pl-3 pr-4 hidden md:table-cell text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {row.occurrence?.completedAt
                              ? formatTimestampDisplay(row.occurrence.completedAt, dateFormat, timeFormat)
                              : '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {historicalRows.length > 200 && (
              <p className="px-4 py-2.5 text-xs text-slate-500 border-t border-slate-100 dark:border-slate-800">
                Showing first 200 of {historicalRows.length} records. Export CSV for the full set.
              </p>
            )}
          </div>
        </>
      ) : (
        /* Recently Deleted / Trash Recovery */
        <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recently deleted tasks ({trashedTasks.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Restore any task back to its list, or permanently delete it with confirmation.
            </p>
          </div>
          {trashedTasks.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Trash is empty. Deleted tasks appear here for recovery.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {trashedTasks.map((task) => {
                const list = listMap.get(task.listId);
                return (
                  <div
                    key={task.taskId}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {list?.name || 'List'} · Deleted {task.deletedAt ? formatTimestampDisplay(task.deletedAt, dateFormat, timeFormat) : 'recently'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRestoreTask(task)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 text-[#1D4ED8] dark:text-[#93C5FD] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => onPermanentDeleteTask(task)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 dark:bg-red-950/35 text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete forever
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
