import { useMemo, useState } from 'react';
import { CalendarDays, Pencil, RotateCcw, Search, Trash2 } from 'lucide-react';
import type {
  DateFormatOption,
  HistoryRange,
  HistoryStatusFilter,
  TaskItem,
  TimeFormatOption,
} from '../types';
import {
  addDaysToDateString,
  filterTasksByHistory,
  formatDateDisplay,
  formatTimestampDisplay,
  isTaskOverdue,
  sortTasks,
} from '../utils/taskLogic';

interface HistoryViewProps {
  tasks: TaskItem[];
  loading: boolean;
  todayStr: string;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  onToggleComplete: (task: TaskItem) => void;
  onEdit: (task: TaskItem) => void;
  onMoveDate: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
  onRestore: (task: TaskItem) => void;
  onPermanentDelete: (task: TaskItem) => void;
}

const RANGE_TABS: Array<{ id: HistoryRange; label: string }> = [
  { id: 'all', label: 'All records' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'custom', label: 'Custom range' },
];

const STATUS_TABS: Array<{ id: HistoryStatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'completed', label: 'Completed' },
  { id: 'pending', label: 'Pending' },
  { id: 'overdue', label: 'Overdue' },
];

export function HistoryView({
  tasks,
  loading,
  todayStr,
  dateFormat,
  timeFormat,
  onToggleComplete,
  onEdit,
  onMoveDate,
  onDelete,
  onRestore,
  onPermanentDelete,
}: HistoryViewProps) {
  const [section, setSection] = useState<'records' | 'trash'>('records');
  const [range, setRange] = useState<HistoryRange>('all');
  const [status, setStatus] = useState<HistoryStatusFilter>('all');
  const [customStart, setCustomStart] = useState(addDaysToDateString(todayStr, -14));
  const [customEnd, setCustomEnd] = useState(todayStr);
  const [searchQuery, setSearchQuery] = useState('');

  const trashedTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.isDeleted)
        .sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0)),
    [tasks]
  );

  const filteredRecords = useMemo(() => {
    const byRangeAndStatus = filterTasksByHistory(
      tasks,
      range,
      status,
      todayStr,
      customStart,
      customEnd
    );
    const q = searchQuery.trim().toLowerCase();
    const searched = q
      ? byRangeAndStatus.filter((t) =>
          `${t.title} ${t.description} ${t.category} ${t.date}`.toLowerCase().includes(q)
        )
      : byRangeAndStatus;
    return sortTasks(searched, 'date-desc');
  }, [tasks, range, status, todayStr, customStart, customEnd, searchQuery]);

  const activeCount = tasks.filter((t) => !t.isDeleted).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Task History
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Old records are never automatically deleted. Browse past tasks, completion dates, and recover deleted items.
          </p>
        </div>

        {/* Records vs Trash switcher */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setSection('records')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              section === 'records'
                ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            All records ({activeCount})
          </button>
          <button
            type="button"
            onClick={() => setSection('trash')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              section === 'trash'
                ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Trash ({trashedTasks.length})
          </button>
        </div>
      </div>

      {section === 'records' ? (
        <>
          {/* Filter controls */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 w-fit max-w-full">
              {RANGE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRange(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    range === tab.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {range === 'custom' && (
              <div className="flex flex-wrap items-end gap-3 p-4 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
                <div>
                  <label
                    htmlFor="history-start-date"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    From date
                  </label>
                  <input
                    id="history-start-date"
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="history-end-date"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    To date
                  </label>
                  <input
                    id="history-end-date"
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Search history records"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search historical tasks..."
                  className="w-full pl-10 pr-3.5 py-2 rounded-lg text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
                {STATUS_TABS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStatus(s.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      status === s.id
                        ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Records table */}
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
            {loading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
                ))}
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                  No task records found for this filter
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Try widening your date range or selecting &ldquo;All&rdquo; status.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[720px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 pl-5 pr-3">Task</th>
                      <th className="py-3 px-3">Scheduled</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Created</th>
                      <th className="py-3 px-3">Completed</th>
                      <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                    {filteredRecords.map((task) => {
                      const overdue = isTaskOverdue(task, todayStr);
                      const statusLabel = task.isCompleted
                        ? 'Completed'
                        : overdue
                          ? 'Overdue'
                          : 'Pending';
                      const statusColor = task.isCompleted
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : overdue
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400';

                      return (
                        <tr
                          key={task.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3.5 pl-5 pr-3 max-w-[260px]">
                            <div className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={task.isCompleted}
                                onChange={() => onToggleComplete(task)}
                                aria-label={
                                  task.isCompleted
                                    ? `Mark "${task.title}" pending`
                                    : `Mark "${task.title}" completed`
                                }
                                className="mt-1 w-4 h-4 rounded accent-[#2563EB] cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <p
                                  className={`font-medium truncate ${
                                    task.isCompleted
                                      ? 'line-through text-slate-400 dark:text-slate-500'
                                      : 'text-slate-900 dark:text-slate-100'
                                  }`}
                                >
                                  {task.title}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                  {task.category} · {task.priority}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                            {formatDateDisplay(task.date, dateFormat, todayStr)}
                          </td>
                          <td className={`py-3.5 px-3 text-xs font-medium whitespace-nowrap ${statusColor}`}>
                            {statusLabel}
                          </td>
                          <td className="py-3.5 px-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {formatTimestampDisplay(task.createdAt, dateFormat, timeFormat)}
                          </td>
                          <td className="py-3.5 px-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {formatTimestampDisplay(task.completedAt, dateFormat, timeFormat)}
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onMoveDate(task)}
                                aria-label={`Move "${task.title}" to another date`}
                                className="p-1.5 rounded-md text-slate-400 hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <CalendarDays className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onEdit(task)}
                                aria-label={`Edit "${task.title}"`}
                                className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDelete(task)}
                                aria-label={`Move "${task.title}" to trash`}
                                className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Recently Deleted / Trash Recovery */
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          {trashedTasks.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                Trash is empty
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tasks you delete land here first so you can restore them anytime.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {trashedTasks.map((task) => (
                <div
                  key={task.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                      Scheduled {formatDateDisplay(task.date, dateFormat)} · Deleted{' '}
                      {formatTimestampDisplay(task.deletedAt, dateFormat, timeFormat)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestore(task)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/55 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onPermanentDelete(task)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/35 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete permanently</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
