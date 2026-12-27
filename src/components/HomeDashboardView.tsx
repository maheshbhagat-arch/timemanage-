import { useMemo, useRef, useEffect } from 'react';
import {
  ArrowRight,
  CalendarClock,
  MessageSquareText,
  Plus,
  Search,
  Settings,
  Table2,
  X,
} from 'lucide-react';
import type { DateFormatOption, TimeFormatOption } from '../types';
import type {
  AiDailyCache,
  AiPreferences,
  DailySheetRow,
  OccurrenceStatus,
  TaskList,
  TaskOccurrence,
  TaskTemplate,
  WorkspaceView,
} from '../types/workspace';
import {
  buildDailySheetRows,
  computeDayStats,
  describeSchedule,
} from '../utils/recurrenceEngine';
import {
  addDaysToDateString,
  formatAbsoluteDate,
  formatLongHeaderDate,
  formatTimeDisplay,
  getGreeting,
  parseLocalDate,
} from '../utils/taskLogic';
import { ListProgressWidget } from './ListProgressWidget';
import { TaskCheckbox } from './TaskCheckbox';

interface HomeDashboardViewProps {
  ownerName: string;
  lists: TaskList[];
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  todayStr: string;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  globalQuery: string;
  onGlobalQueryChange: (q: string) => void;
  aiPrefs: AiPreferences;
  aiDailyCache: AiDailyCache | null;
  aiConfigured: boolean | null;
  onNavigate: (view: WorkspaceView, listId?: string, dateStr?: string) => void;
  onOpenNewTask: () => void;
  onOpenTaskSettings: (task: TaskTemplate) => void;
  onSetStatus: (row: DailySheetRow, status: OccurrenceStatus) => Promise<void>;
  onRequestAiGreeting: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function HomeDashboardView({
  ownerName,
  lists,
  allTasks,
  allOccurrences,
  todayStr,
  dateFormat,
  timeFormat,
  globalQuery,
  onGlobalQueryChange,
  aiPrefs,
  aiDailyCache,
  aiConfigured,
  onNavigate,
  onOpenNewTask,
  onOpenTaskSettings,
  onSetStatus,
  onRequestAiGreeting,
  searchInputRef,
}: HomeDashboardViewProps) {
  const localRef = useRef<HTMLInputElement | null>(null);
  const inputRef = searchInputRef ?? localRef;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inputRef]);

  const tomorrowStr = addDaysToDateString(todayStr, 1);
  const listMap = useMemo(() => new Map(lists.map((l) => [l.listId, l])), [lists]);

  const todayRows = useMemo(
    () => buildDailySheetRows(allTasks, allOccurrences, todayStr, todayStr),
    [allTasks, allOccurrences, todayStr]
  );

  const tomorrowRows = useMemo(
    () => buildDailySheetRows(allTasks, allOccurrences, tomorrowStr, todayStr),
    [allTasks, allOccurrences, tomorrowStr, todayStr]
  );

  const todayStats = useMemo(() => computeDayStats(todayRows), [todayRows]);

  const globalMatches = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    return allTasks
      .filter((t) => !t.isDeleted)
      .filter((t) => {
        const listName = listMap.get(t.listId)?.name || '';
        const hay = `${t.title} ${t.description} ${t.category} ${t.notes} ${listName}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 20);
  }, [allTasks, globalQuery, listMap]);

  const nowDate = new Date();
  const greeting = getGreeting(nowDate.getHours());
  const firstName = ownerName.trim().split(/\s+/)[0] || 'there';
  const headerDateObj = parseLocalDate(todayStr);
  const formattedHeaderDate = Number.isNaN(headerDateObj.getTime())
    ? formatLongHeaderDate(nowDate)
    : formatLongHeaderDate(headerDateObj);

  const hasTodayCache = aiDailyCache && aiDailyCache.date === todayStr;

  return (
    <div className="space-y-6">
      {/* Header & Quick actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {formattedHeaderDate}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mt-0.5">
            {greeting}, {firstName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('sheet', lists[0]?.listId, todayStr)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Table2 className="w-4 h-4" />
            <span>Open task sheet</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add task</span>
          </button>
        </div>
      </div>

      {/* Global Search across all lists */}
      <div className="relative">
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 focus-within:border-[#2563EB]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            aria-label="Search tasks across all lists"
            value={globalQuery}
            onChange={(e) => onGlobalQueryChange(e.target.value)}
            placeholder="Search tasks across every list, note, or category... (Press /)"
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          {globalQuery && (
            <button
              type="button"
              onClick={() => onGlobalQueryChange('')}
              aria-label="Clear search"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {globalQuery.trim() && (
          <div className="mt-2 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              {globalMatches.length} matching task{globalMatches.length === 1 ? '' : 's'}
            </div>
            {globalMatches.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No tasks match &ldquo;{globalQuery}&rdquo;.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {globalMatches.map((task) => {
                  const list = listMap.get(task.listId);
                  return (
                    <div
                      key={task.taskId}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <button
                        type="button"
                        onClick={() => onNavigate('sheet', task.listId, todayStr)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {list?.name || 'List'} · {describeSchedule(task)}
                          {task.isArchived ? ' · Archived' : ''}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenTaskSettings(task)}
                        aria-label={`Settings for ${task.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Cached AI Morning Greeting banner (never fabricates fake AI text) */}
      {aiPrefs.enabled && (hasTodayCache || aiConfigured) && (
        <div className="rounded-2xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 border border-blue-200/80 dark:border-blue-900/60 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD] flex items-center gap-1.5">
              <MessageSquareText className="w-3.5 h-3.5" />
              <span>Daily motivation · NVIDIA Nemotron 3 Ultra</span>
            </p>
            {hasTodayCache ? (
              <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                {aiDailyCache.greeting}
              </p>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Ready to generate your daily focus note from today&apos;s real task sheet.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={hasTodayCache ? () => onNavigate('ai') : onRequestAiGreeting}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-blue-200 dark:border-blue-800 text-[#1D4ED8] dark:text-[#93C5FD] hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            {hasTodayCache ? 'Open AI coach' : 'Generate greeting'}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'Scheduled today', value: todayStats.total, tone: 'text-slate-900 dark:text-slate-100' },
          { label: 'Completed', value: todayStats.completed, tone: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Pending', value: todayStats.pending, tone: 'text-[#2563EB] dark:text-[#60A5FA]' },
          { label: 'Skipped', value: todayStats.skipped, tone: 'text-amber-600 dark:text-amber-400' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-5 py-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className={`font-display text-2xl sm:text-3xl font-semibold tabular-nums mt-1 ${kpi.tone}`}>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Main Split: Today's Spreadsheet Preview + Live Progress Widget */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section className="xl:col-span-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s sheet · {formatAbsoluteDate(todayStr, dateFormat)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Across {lists.filter((l) => !l.isArchived).length} active list{lists.filter((l) => !l.isArchived).length === 1 ? '' : 's'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('today')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>Full view</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-4 pr-2 w-12 text-center">SN</th>
                  <th className="py-2.5 px-3">TASK NAME</th>
                  <th className="py-2.5 px-3 hidden sm:table-cell w-28">LIST</th>
                  <th className="py-2.5 px-3 hidden md:table-cell w-24">TIME</th>
                  <th className="py-2.5 px-3 w-20 text-center">DONE</th>
                  <th className="py-2.5 pl-2 pr-4 w-16 text-center">SET</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-6 text-center">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        Nothing scheduled for today yet.
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Click Add task to insert your first daily routine or one-time item.
                      </p>
                    </td>
                  </tr>
                ) : (
                  todayRows.slice(0, 12).map((row, idx) => {
                    const list = listMap.get(row.task.listId);
                    const done = row.status === 'completed';
                    return (
                      <tr
                        key={`${row.task.listId}-${row.task.taskId}`}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35"
                      >
                        <td className="py-3 pl-4 pr-2 text-center font-mono text-xs text-slate-400 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-3">
                          <p
                            className={`text-sm font-medium ${
                              done
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : row.status === 'skipped'
                                  ? 'italic text-amber-700 dark:text-amber-400'
                                  : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {row.task.title}
                          </p>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500">
                            {row.task.priority} · {describeSchedule(row.task)}
                          </p>
                        </td>
                        <td className="py-3 px-3 hidden sm:table-cell text-xs text-slate-500 dark:text-slate-400 truncate max-w-[120px]">
                          {list?.name || 'List'}
                        </td>
                        <td className="py-3 px-3 hidden md:table-cell text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {row.task.reminderTime ? formatTimeDisplay(row.task.reminderTime, timeFormat) : '—'}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="inline-flex justify-center">
                            <TaskCheckbox
                              status={row.status}
                              styleVariant={
                                row.task.checkboxStyleOverride !== 'inherit'
                                  ? row.task.checkboxStyleOverride
                                  : list?.displaySettings.checkboxStyle || 'square'
                              }
                              label={`Toggle "${row.task.title}"`}
                              onToggle={() => onSetStatus(row, done ? 'pending' : 'completed')}
                            />
                          </div>
                        </td>
                        <td className="py-3 pl-2 pr-4 text-center">
                          <button
                            type="button"
                            onClick={() => onOpenTaskSettings(row.task)}
                            aria-label={`Settings for ${row.task.title}`}
                            className="p-1.5 rounded-md text-slate-400 hover:text-[#2563EB] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Settings className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {todayRows.length > 12 && (
            <div className="px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              Showing 12 of {todayRows.length} tasks.{' '}
              <button
                type="button"
                onClick={() => onNavigate('today')}
                className="font-medium text-[#2563EB] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>
          )}
        </section>

        <div className="xl:col-span-4 space-y-5">
          <ListProgressWidget
            title="Overall daily progress"
            subtitle={`Today · ${formatAbsoluteDate(todayStr, dateFormat)}`}
            stats={todayStats}
            graphStyle="donut"
            colorTheme="blue"
          />

          {/* Tomorrow preview */}
          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarClock className="w-4 h-4 text-[#2563EB] shrink-0" />
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Tomorrow preview
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('tomorrow')}
                className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
              >
                Plan tomorrow
              </button>
            </div>
            {tomorrowRows.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No tasks scheduled for {formatAbsoluteDate(tomorrowStr, dateFormat)}.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {tomorrowRows.slice(0, 5).map((row) => (
                  <li key={`${row.task.listId}-${row.task.taskId}`} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
                      {row.task.title}
                    </span>
                    <span className="text-slate-400 tabular-nums shrink-0">
                      {row.task.reminderTime ? formatTimeDisplay(row.task.reminderTime, timeFormat) : row.task.priority}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {tomorrowRows.length > 5 && (
              <p className="mt-2 text-[11px] text-slate-400">
                +{tomorrowRows.length - 5} more scheduled
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
