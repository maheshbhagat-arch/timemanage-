import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  Plus,
  Settings,
} from 'lucide-react';
import type {
  DailySheetRow,
  OccurrenceStatus,
  TaskList,
  TaskOccurrence,
  TaskTemplate,
} from '../types/workspace';
import { buildDailySheetRows } from '../utils/recurrenceEngine';
import { addDaysToDateString, parseLocalDate } from '../utils/taskLogic';
import { TaskCheckbox } from './TaskCheckbox';

interface WeeklyPlannerViewProps {
  lists: TaskList[];
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  todayStr: string;
  dailyCapacityMinutes: number;
  onSetStatus: (row: DailySheetRow, status: OccurrenceStatus) => Promise<void>;
  onMoveTaskToDate: (task: TaskTemplate, fromDate: string, toDate: string) => Promise<void>;
  onCopyWeek: (sourceMonday: string, targetMonday: string) => Promise<void>;
  onOpenNewTaskAtDate: (dateStr: string) => void;
  onOpenTaskSettings: (task: TaskTemplate) => void;
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getMondayOfWeek(dateStr: string): string {
  const dt = parseLocalDate(dateStr);
  if (Number.isNaN(dt.getTime())) return dateStr;
  const day = dt.getDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? -6 : 1 - day;
  return addDaysToDateString(dateStr, diff);
}

export function WeeklyPlannerView({
  lists,
  allTasks,
  allOccurrences,
  todayStr,
  dailyCapacityMinutes,
  onSetStatus,
  onMoveTaskToDate,
  onCopyWeek,
  onOpenNewTaskAtDate,
  onOpenTaskSettings,
}: WeeklyPlannerViewProps) {
  const [mondayStr, setMondayStr] = useState(() => getMondayOfWeek(todayStr));
  const [dragPayload, setDragPayload] = useState<{ task: TaskTemplate; fromDate: string } | null>(null);
  const [hoverDate, setHoverDate] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);

  const listMap = useMemo(() => new Map(lists.map((l) => [l.listId, l])), [lists]);

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToDateString(mondayStr, i)),
    [mondayStr]
  );

  const rowsByDate = useMemo(() => {
    const map = new Map<string, DailySheetRow[]>();
    for (const d of weekDates) {
      map.set(d, buildDailySheetRows(allTasks, allOccurrences, d, todayStr));
    }
    return map;
  }, [weekDates, allTasks, allOccurrences, todayStr]);

  const handleDrop = async (targetDate: string) => {
    setHoverDate(null);
    if (!dragPayload || dragPayload.fromDate === targetDate) {
      setDragPayload(null);
      return;
    }
    const { task, fromDate } = dragPayload;
    setDragPayload(null);
    await onMoveTaskToDate(task, fromDate, targetDate);
  };

  const handleCopyPrevWeek = async () => {
    setCopying(true);
    try {
      await onCopyWeek(addDaysToDateString(mondayStr, -7), mondayStr);
    } finally {
      setCopying(false);
    }
  };

  const weekLabel = `${weekDates[0]} → ${weekDates[6]}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Weekly Planner
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Monday–Sunday overview. Drag &amp; drop any task card to shift it to another day.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-1">
            <button
              type="button"
              onClick={() => setMondayStr((m) => addDaysToDateString(m, -7))}
              aria-label="Previous week"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMondayStr(getMondayOfWeek(todayStr))}
              className="px-3 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              This week
            </button>
            <button
              type="button"
              onClick={() => setMondayStr((m) => addDaysToDateString(m, 7))}
              aria-label="Next week"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopyPrevWeek}
            disabled={copying}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copying ? 'Copying...' : 'Copy previous week'}</span>
          </button>
        </div>
      </div>

      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
        Week range: {weekLabel} · Daily capacity target: {Math.round(dailyCapacityMinutes / 60)}h
      </p>

      {/* 7-column Mon–Sun drag & drop board */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 items-start">
        {weekDates.map((dateStr, idx) => {
          const rows = rowsByDate.get(dateStr) ?? [];
          const isToday = dateStr === todayStr;
          const isSunday = idx === 6;
          const doneCount = rows.filter((r) => r.status === 'completed').length;
          const totalMins = rows.reduce((sum, r) => sum + (r.task.estimatedMinutes || 30), 0);
          const overloaded = totalMins > dailyCapacityMinutes;
          const isDropTarget = hoverDate === dateStr;

          return (
            <div
              key={dateStr}
              onDragOver={(e) => {
                e.preventDefault();
                setHoverDate(dateStr);
              }}
              onDragLeave={() => {
                if (hoverDate === dateStr) setHoverDate(null);
              }}
              onDrop={() => handleDrop(dateStr)}
              className={`rounded-2xl border transition-colors min-h-[300px] flex flex-col ${
                isDropTarget
                  ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 border-[#2563EB] ring-2 ring-[#2563EB]/30'
                  : isToday
                    ? 'bg-white dark:bg-[#111827] border-[#2563EB]/70 shadow-sm'
                    : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800'
              }`}
            >
              {/* Column header */}
              <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <p
                    className={`text-xs font-semibold ${
                      isToday
                        ? 'text-[#2563EB] dark:text-[#60A5FA]'
                        : isSunday
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {DAY_NAMES[idx]}
                    {isToday ? ' · Today' : ''}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {dateStr.slice(5)} · {doneCount}/{rows.length}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenNewTaskAtDate(dateStr)}
                  aria-label={`Add task on ${dateStr}`}
                  className="p-1 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Tasks list */}
              <div className="p-2.5 flex-1 space-y-2">
                {rows.length === 0 ? (
                  <p className="py-6 text-center text-[11px] text-slate-400">
                    Drop task here
                  </p>
                ) : (
                  rows.map((row) => {
                    const done = row.status === 'completed';
                    const list = listMap.get(row.task.listId);
                    return (
                      <div
                        key={`${dateStr}-${row.task.taskId}`}
                        draggable
                        onDragStart={() => setDragPayload({ task: row.task, fromDate: dateStr })}
                        className="group rounded-xl p-2.5 bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 hover:border-[#2563EB]/60 cursor-grab active:cursor-grabbing space-y-1.5"
                      >
                        <div className="flex items-start gap-2">
                          <GripVertical className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0 mt-0.5 hidden sm:block" />
                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-xs font-medium leading-snug ${
                                done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {row.task.title}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate mt-0.5">
                              {list?.name || 'List'}
                              {row.task.reminderTime ? ` · ${row.task.reminderTime}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/50 dark:border-slate-800">
                          <TaskCheckbox
                            status={row.status}
                            styleVariant="circle"
                            label={`Toggle "${row.task.title}" on ${dateStr}`}
                            onToggle={() => onSetStatus(row, done ? 'pending' : 'completed')}
                          />
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              {row.task.estimatedMinutes || 30}m
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenTaskSettings(row.task)}
                              aria-label={`Settings for ${row.task.title}`}
                              className="p-0.5 rounded text-slate-400 hover:text-[#2563EB] cursor-pointer"
                            >
                              <Settings className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Capacity footer */}
              <div className="px-3 py-2 border-t border-slate-100 dark:border-slate-800 text-[10px] flex items-center justify-between">
                <span className="text-slate-400 tabular-nums">
                  {Math.round(totalMins / 60 * 10) / 10}h load
                </span>
                {overloaded && (
                  <span className="font-semibold text-amber-600 dark:text-amber-400">Overload</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
