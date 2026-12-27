import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { DateFormatOption, TaskItem, TimeFormatOption } from '../types';
import {
  formatDateDisplay,
  getMonthGrid,
  getMonthLabel,
  parseLocalDate,
  sortTasks,
} from '../utils/taskLogic';
import { TaskCard } from './TaskCard';

interface CalendarViewProps {
  tasks: TaskItem[];
  loading: boolean;
  todayStr: string;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  onQuickAdd: (defaultDate?: string) => void;
  onToggleComplete: (task: TaskItem) => void;
  onEdit: (task: TaskItem) => void;
  onMoveDate: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView({
  tasks,
  loading,
  todayStr,
  dateFormat,
  timeFormat,
  onQuickAdd,
  onToggleComplete,
  onEdit,
  onMoveDate,
  onDelete,
}: CalendarViewProps) {
  const initialDate = parseLocalDate(todayStr);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const cells = useMemo(() => getMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, { total: number; pending: number; completed: number }>();
    for (const task of tasks) {
      if (task.isDeleted) continue;
      const entry = map.get(task.date) ?? { total: 0, pending: 0, completed: 0 };
      entry.total += 1;
      if (task.isCompleted) entry.completed += 1;
      else entry.pending += 1;
      map.set(task.date, entry);
    }
    return map;
  }, [tasks]);

  const selectedDayTasks = useMemo(
    () => sortTasks(tasks.filter((t) => !t.isDeleted && t.date === selectedDate), 'date-asc'),
    [tasks, selectedDate]
  );

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = parseLocalDate(todayStr);
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayStr);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Select any past, present, or future date to inspect or schedule tasks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onQuickAdd(selectedDate)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add for {formatDateDisplay(selectedDate, dateFormat, todayStr)}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Month Grid */}
        <section className="xl:col-span-7 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {getMonthLabel(viewYear, viewMonth)}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goToday}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((wd) => (
              <div
                key={wd}
                className="text-center text-[11px] font-medium text-slate-400 dark:text-slate-500 py-1.5"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const info = tasksByDate.get(cell.dateStr);
              const isSelected = cell.dateStr === selectedDate;
              const isToday = cell.dateStr === todayStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  aria-pressed={isSelected}
                  aria-label={`${cell.dateStr}${info ? `, ${info.total} tasks` : ''}`}
                  className={`relative min-h-[54px] sm:min-h-[62px] rounded-xl p-1.5 flex flex-col items-center justify-between border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/45 border-[#2563EB] dark:border-[#3B82F6] text-[#1D4ED8] dark:text-[#DBEAFE]'
                      : isToday
                        ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100'
                        : cell.inCurrentMonth
                          ? 'bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200'
                          : 'bg-transparent border-transparent text-slate-400/70 dark:text-slate-600 hover:bg-slate-50/60 dark:hover:bg-slate-800/30'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-medium tabular-nums">
                    {cell.dayNumber}
                  </span>
                  {info && info.total > 0 && (
                    <span className="text-[10px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                      {info.pending > 0 ? `${info.pending} due` : `${info.completed} done`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Day Agenda */}
        <section className="xl:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                {formatDateDisplay(selectedDate, dateFormat, todayStr)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {selectedDayTasks.length} {selectedDayTasks.length === 1 ? 'task' : 'tasks'} scheduled
              </p>
            </div>
            <button
              type="button"
              onClick={() => onQuickAdd(selectedDate)}
              className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
            >
              + Add task
            </button>
          </div>

          {loading ? (
            <div className="h-32 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 animate-pulse" />
          ) : selectedDayTasks.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-dashed border-slate-200 dark:border-slate-800 px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                No tasks on this date
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Schedule work ahead or log a task from an earlier day.
              </p>
              <button
                type="button"
                onClick={() => onQuickAdd(selectedDate)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/55 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add task for this day</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedDayTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  todayStr={todayStr}
                  dateFormat={dateFormat}
                  timeFormat={timeFormat}
                  showDate={false}
                  compact
                  onToggleComplete={onToggleComplete}
                  onEdit={onEdit}
                  onMoveDate={onMoveDate}
                  onDelete={onDelete}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
