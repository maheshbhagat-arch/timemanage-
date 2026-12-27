import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Settings,
  SkipForward,
  Table2,
} from 'lucide-react';
import type { DateFormatOption, TimeFormatOption } from '../types';
import type {
  DailySheetRow,
  OccurrenceStatus,
  TaskList,
  TaskOccurrence,
  TaskTemplate,
} from '../types/workspace';
import { buildDailySheetRows, computeDayStats } from '../utils/recurrenceEngine';
import {
  formatAbsoluteDate,
  formatTimeDisplay,
  getMonthGrid,
  getMonthLabel,
  parseLocalDate,
} from '../utils/taskLogic';
import { TaskCheckbox } from './TaskCheckbox';

interface WorkspaceCalendarViewProps {
  lists: TaskList[];
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  todayStr: string;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  onSetStatus: (row: DailySheetRow, status: OccurrenceStatus) => Promise<void>;
  onOpenSheetAtDate: (dateStr: string, listId?: string) => void;
  onOpenNewTaskAtDate: (dateStr: string) => void;
  onOpenTaskSettings: (task: TaskTemplate) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function WorkspaceCalendarView({
  lists,
  allTasks,
  allOccurrences,
  todayStr,
  dateFormat,
  timeFormat,
  onSetStatus,
  onOpenSheetAtDate,
  onOpenNewTaskAtDate,
  onOpenTaskSettings,
}: WorkspaceCalendarViewProps) {
  const initialDate = parseLocalDate(todayStr);
  const [viewYear, setViewYear] = useState(
    Number.isNaN(initialDate.getTime()) ? new Date().getFullYear() : initialDate.getFullYear()
  );
  const [viewMonth, setViewMonth] = useState(
    Number.isNaN(initialDate.getTime()) ? new Date().getMonth() : initialDate.getMonth()
  );
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [listFilter, setListFilter] = useState('all');

  const filteredTasks = useMemo(
    () => (listFilter === 'all' ? allTasks : allTasks.filter((t) => t.listId === listFilter)),
    [allTasks, listFilter]
  );
  const filteredOccs = useMemo(
    () => (listFilter === 'all' ? allOccurrences : allOccurrences.filter((o) => o.listId === listFilter)),
    [allOccurrences, listFilter]
  );
  const listMap = useMemo(() => new Map(lists.map((l) => [l.listId, l])), [lists]);

  const cells = useMemo(() => getMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const cellStatsMap = useMemo(() => {
    const map = new Map<string, { total: number; completed: number; skipped: number }>();
    for (const c of cells) {
      const rows = buildDailySheetRows(filteredTasks, filteredOccs, c.dateStr, todayStr);
      const st = computeDayStats(rows);
      map.set(c.dateStr, { total: st.total, completed: st.completed, skipped: st.skipped });
    }
    return map;
  }, [cells, filteredTasks, filteredOccs, todayStr]);

  const selectedRows = useMemo(
    () => buildDailySheetRows(filteredTasks, filteredOccs, selectedDate, todayStr),
    [filteredTasks, filteredOccs, selectedDate, todayStr]
  );
  const selectedStats = useMemo(() => computeDayStats(selectedRows), [selectedRows]);

  const shiftMonth = (delta: number) => {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            View recurring &amp; one-time schedules on any date. Clicking a day opens its agenda.
          </p>
        </div>

        <select
          aria-label="Filter calendar by list"
          value={listFilter}
          onChange={(e) => setListFilter(e.target.value)}
          className="px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 self-start sm:self-auto"
        >
          <option value="all">All task lists</option>
          {lists.map((l) => (
            <option key={l.listId} value={l.listId}>
              {l.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Month Grid */}
        <section className="xl:col-span-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {getMonthLabel(viewYear, viewMonth)}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const dt = parseLocalDate(todayStr);
                  if (!Number.isNaN(dt.getTime())) {
                    setViewYear(dt.getFullYear());
                    setViewMonth(dt.getMonth());
                  }
                  setSelectedDate(todayStr);
                }}
                className="px-3 py-1 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className={`py-2 text-center text-[11px] font-semibold ${
                  wd === 'Sun'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80">
            {cells.map((cell) => {
              const info = cellStatsMap.get(cell.dateStr) || { total: 0, completed: 0, skipped: 0 };
              const isToday = cell.dateStr === todayStr;
              const isSelected = cell.dateStr === selectedDate;
              const allDone = info.total > 0 && info.completed + info.skipped === info.total;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`min-h-[76px] sm:min-h-[88px] p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 ring-2 ring-inset ring-[#2563EB]'
                      : cell.inCurrentMonth
                        ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        : 'bg-slate-50/50 dark:bg-slate-900/35 text-slate-400'
                  }`}
                >
                  <span
                    className={`text-xs font-medium tabular-nums inline-flex items-center justify-center w-6 h-6 rounded-full ${
                      isToday
                        ? 'bg-[#2563EB] text-white font-semibold'
                        : cell.inCurrentMonth
                          ? 'text-slate-800 dark:text-slate-200'
                          : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {cell.dayNumber}
                  </span>

                  {info.total > 0 && (
                    <div className="space-y-1">
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${allDone ? 'bg-emerald-500' : 'bg-[#2563EB]'}`}
                          style={{
                            width: `${Math.min(100, Math.round((info.completed / info.total) * 100))}%`,
                          }}
                        />
                      </div>
                      <p className="text-[10px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                        {info.completed}/{info.total}
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Day Agenda Panel */}
        <section className="xl:col-span-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {formatAbsoluteDate(selectedDate, dateFormat)}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedStats.completed}/{selectedStats.total} done · {selectedStats.completionPercent}%
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenNewTaskAtDate(selectedDate)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                onOpenSheetAtDate(selectedDate, listFilter === 'all' ? undefined : listFilter)
              }
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 text-[#1D4ED8] dark:text-[#93C5FD] cursor-pointer"
            >
              <Table2 className="w-3.5 h-3.5" />
              Open spreadsheet for this date
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[500px] overflow-y-auto">
            {selectedRows.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No tasks scheduled on this date.
              </p>
            ) : (
              selectedRows.map((row) => {
                const list = listMap.get(row.task.listId);
                const done = row.status === 'completed';
                const skipped = row.status === 'skipped';
                return (
                  <div
                    key={`${row.task.listId}-${row.task.taskId}`}
                    className="px-4 py-3 flex items-center gap-3"
                  >
                    <TaskCheckbox
                      status={row.status}
                      styleVariant={
                        row.task.checkboxStyleOverride !== 'inherit'
                          ? row.task.checkboxStyleOverride
                          : list?.displaySettings.checkboxStyle || 'square'
                      }
                      label={`Toggle "${row.task.title}" on ${selectedDate}`}
                      onToggle={() => onSetStatus(row, done ? 'pending' : 'completed')}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          done
                            ? 'line-through text-slate-400'
                            : skipped
                              ? 'italic text-amber-700 dark:text-amber-400'
                              : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {row.task.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {list?.name || 'List'}
                        {row.task.reminderTime ? ` · ${formatTimeDisplay(row.task.reminderTime, timeFormat)}` : ''}
                        {row.isOverdue ? ' · Overdue' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSetStatus(row, skipped ? 'pending' : 'skipped')}
                        title={skipped ? 'Restore' : 'Skip'}
                        className="p-1.5 rounded text-slate-400 hover:text-amber-600 cursor-pointer"
                      >
                        {skipped ? <RotateCcw className="w-3.5 h-3.5" /> : <SkipForward className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenTaskSettings(row.task)}
                        aria-label={`Settings for ${row.task.title}`}
                        className="p-1.5 rounded text-slate-400 hover:text-[#2563EB] cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
