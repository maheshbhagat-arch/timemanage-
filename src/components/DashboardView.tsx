import { Plus, ArrowRight, AlertCircle } from 'lucide-react';
import type { DateFormatOption, NavView, TaskItem, TimeFormatOption } from '../types';
import {
  addDaysToDateString,
  computeTaskStats,
  formatLongHeaderDate,
  getGreeting,
  isTaskOverdue,
  sortTasks,
} from '../utils/taskLogic';
import { TaskCard } from './TaskCard';

interface DashboardViewProps {
  userName: string;
  tasks: TaskItem[];
  loading: boolean;
  todayStr: string;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  onQuickAdd: (defaultDate?: string) => void;
  onNavigate: (view: NavView) => void;
  onToggleComplete: (task: TaskItem) => void;
  onEdit: (task: TaskItem) => void;
  onMoveDate: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
}

export function DashboardView({
  userName,
  tasks,
  loading,
  todayStr,
  dateFormat,
  timeFormat,
  onQuickAdd,
  onNavigate,
  onToggleComplete,
  onEdit,
  onMoveDate,
  onDelete,
}: DashboardViewProps) {
  const now = new Date();
  const greeting = getGreeting(now.getHours());
  const firstName = userName.trim().split(/\s+/)[0] || 'there';
  const tomorrowStr = addDaysToDateString(todayStr, 1);

  const stats = computeTaskStats(tasks, todayStr);
  const activeTasks = tasks.filter((t) => !t.isDeleted);
  const overdueTasks = sortTasks(activeTasks.filter((t) => isTaskOverdue(t, todayStr)), 'date-asc');
  const todayTasks = sortTasks(activeTasks.filter((t) => t.date === todayStr), 'date-asc');
  const tomorrowTasks = sortTasks(activeTasks.filter((t) => t.date === tomorrowStr), 'date-asc');

  return (
    <div className="space-y-8">
      {/* Greeting header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-1">
            {formatLongHeaderDate(now)}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 [text-wrap:balance]">
            {greeting}, {firstName}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onQuickAdd(todayStr)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Quick Add Task</span>
        </button>
      </div>

      {/* 4-column KPI strip */}
      <section aria-label="Task statistics" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Total tasks</p>
          <p className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {loading ? '—' : stats.total}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Completed</p>
          <p className="font-display text-3xl font-semibold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums">
            {loading ? '—' : stats.completed}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Pending</p>
          <p className="font-display text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {loading ? '—' : stats.pending}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Progress</p>
            <span className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
              {loading ? '—' : `${stats.progressPercent}%`}
            </span>
          </div>
          <p className="font-display text-3xl font-semibold tracking-tight text-[#2563EB] dark:text-[#60A5FA] tabular-nums mb-2.5">
            {loading ? '—' : `${stats.progressPercent}%`}
          </p>
          <div
            className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
            role="progressbar"
            aria-valuenow={stats.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Overall task completion progress"
          >
            <div
              className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
              style={{ width: `${loading ? 0 : stats.progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Overdue notice if any */}
      {!loading && overdueTasks.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/70">
          <div className="flex items-center gap-2.5 text-sm text-amber-900 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              You have <strong className="tabular-nums">{overdueTasks.length}</strong>{' '}
              {overdueTasks.length === 1 ? 'task' : 'tasks'} from previous dates still pending.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:underline cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <span>Review in Task History</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Today & Tomorrow split columns */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Today's list */}
        <section aria-labelledby="dashboard-today-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2.5">
              <h2
                id="dashboard-today-heading"
                className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                Today
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {todayTasks.filter((t) => !t.isCompleted).length} pending · {todayTasks.length} total
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onQuickAdd(todayStr)}
                className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
              >
                + Add for today
              </button>
              <button
                type="button"
                onClick={() => onNavigate('today')}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
              >
                View all
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-[74px] rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : todayTasks.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-dashed border-slate-200 dark:border-slate-800 px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                No tasks scheduled for today
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Add your priorities so you stay focused through the day.
              </p>
              <button
                type="button"
                onClick={() => onQuickAdd(todayStr)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/55 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add today&apos;s first task</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {todayTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  todayStr={todayStr}
                  dateFormat={dateFormat}
                  timeFormat={timeFormat}
                  showDate={false}
                  onToggleComplete={onToggleComplete}
                  onEdit={onEdit}
                  onMoveDate={onMoveDate}
                  onDelete={onDelete}
                />
              ))}
            </div>
          )}
        </section>

        {/* Tomorrow's list */}
        <section aria-labelledby="dashboard-tomorrow-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-2.5">
              <h2
                id="dashboard-tomorrow-heading"
                className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                Tomorrow
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {tomorrowTasks.filter((t) => !t.isCompleted).length} scheduled
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onQuickAdd(tomorrowStr)}
                className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
              >
                + Plan tomorrow
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tomorrow')}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
              >
                View all
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2].map((i) => (
                <div
                  key={i}
                  className="h-[74px] rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : tomorrowTasks.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#111827] border border-dashed border-slate-200 dark:border-slate-800 px-6 py-10 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                Tomorrow is clear
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                Schedule tomorrow&apos;s tasks today to start the morning with momentum.
              </p>
              <button
                type="button"
                onClick={() => onQuickAdd(tomorrowStr)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 hover:bg-[#DBEAFE] dark:hover:bg-[#1E3A8A]/55 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule for tomorrow</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {tomorrowTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  todayStr={todayStr}
                  dateFormat={dateFormat}
                  timeFormat={timeFormat}
                  showDate={false}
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
