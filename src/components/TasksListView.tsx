import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  type DateFormatOption,
  type TaskItem,
  type TaskPriority,
  type TaskSortOption,
  type TimeFormatOption,
} from '../types';
import {
  addDaysToDateString,
  formatAbsoluteDate,
  searchAndFilterTasks,
  sortTasks,
} from '../utils/taskLogic';
import { TaskCard } from './TaskCard';

export type TasksListMode = 'all' | 'today' | 'tomorrow' | 'completed';

interface TasksListViewProps {
  mode: TasksListMode;
  tasks: TaskItem[];
  loading: boolean;
  todayStr: string;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  onQuickAdd: (defaultDate?: string) => void;
  onInlineAdd: (title: string, targetDate: string) => Promise<void>;
  onToggleComplete: (task: TaskItem) => void;
  onEdit: (task: TaskItem) => void;
  onMoveDate: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
}

export function TasksListView({
  mode,
  tasks,
  loading,
  todayStr,
  dateFormat,
  timeFormat,
  onQuickAdd,
  onInlineAdd,
  onToggleComplete,
  onEdit,
  onMoveDate,
  onDelete,
}: TasksListViewProps) {
  const tomorrowStr = addDaysToDateString(todayStr, 1);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'All'>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [sortBy, setSortBy] = useState<TaskSortOption>('date-asc');
  const [inlineTitle, setInlineTitle] = useState('');
  const [addingInline, setAddingInline] = useState(false);

  const defaultDateForMode = mode === 'tomorrow' ? tomorrowStr : todayStr;

  const meta = {
    all: {
      title: 'My Tasks',
      subtitle: 'Search, filter, and organize every scheduled task in one place.',
      addLabel: 'New task',
      emptyTitle: 'No tasks match your view',
      emptyBody: 'Create your first task or clear any active filters.',
    },
    today: {
      title: 'Today',
      subtitle: formatAbsoluteDate(todayStr, dateFormat),
      addLabel: 'Add for today',
      emptyTitle: 'Nothing scheduled for today',
      emptyBody: 'Use the quick bar above or add a detailed task to plan your day.',
    },
    tomorrow: {
      title: 'Tomorrow',
      subtitle: formatAbsoluteDate(tomorrowStr, dateFormat),
      addLabel: 'Add for tomorrow',
      emptyTitle: 'Tomorrow is open',
      emptyBody: 'Schedule tasks ahead of time so tomorrow runs smoothly.',
    },
    completed: {
      title: 'Completed',
      subtitle: 'Every task you have finished. Uncheck any item to reopen it.',
      addLabel: 'New task',
      emptyTitle: 'No completed tasks yet',
      emptyBody: 'Tasks you tick off will appear here with full history preserved.',
    },
  }[mode];

  const categories = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    tasks.forEach((t) => {
      if (!t.isDeleted && t.category) set.add(t.category);
    });
    return Array.from(set);
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const base = tasks.filter((t) => {
      if (t.isDeleted) return false;
      if (mode === 'today') return t.date === todayStr;
      if (mode === 'tomorrow') return t.date === tomorrowStr;
      if (mode === 'completed') return t.isCompleted;
      return true;
    });

    const searched = searchAndFilterTasks(base, {
      query: searchQuery,
      priority: priorityFilter,
      category: categoryFilter,
      status: mode === 'completed' ? 'completed' : statusFilter,
    });

    return sortTasks(searched, mode === 'completed' ? 'date-desc' : sortBy);
  }, [tasks, mode, todayStr, tomorrowStr, searchQuery, priorityFilter, categoryFilter, statusFilter, sortBy]);

  const hasFilters =
    searchQuery.trim() !== '' ||
    priorityFilter !== 'All' ||
    categoryFilter !== 'All' ||
    (mode !== 'completed' && statusFilter !== 'all');

  const clearFilters = () => {
    setSearchQuery('');
    setPriorityFilter('All');
    setCategoryFilter('All');
    setStatusFilter('all');
  };

  const handleInlineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inlineTitle.trim();
    if (!trimmed) return;
    setAddingInline(true);
    try {
      await onInlineAdd(trimmed, defaultDateForMode);
      setInlineTitle('');
    } finally {
      setAddingInline(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {meta.title}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{meta.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => onQuickAdd(defaultDateForMode)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{meta.addLabel}</span>
        </button>
      </div>

      {/* Inline quick-add bar for rapid entry */}
      {mode !== 'completed' && (
        <form onSubmit={handleInlineSubmit} className="flex items-center gap-2.5">
          <input
            type="text"
            aria-label={`Quick add a task for ${mode === 'tomorrow' ? 'tomorrow' : 'today'}`}
            value={inlineTitle}
            onChange={(e) => setInlineTitle(e.target.value)}
            maxLength={140}
            placeholder={
              mode === 'tomorrow'
                ? 'Quickly schedule a task for tomorrow and press Enter...'
                : 'Quickly add a task for today and press Enter...'
            }
            className="flex-1 px-4 py-2.5 rounded-xl text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
          />
          <button
            type="submit"
            disabled={addingInline || !inlineTitle.trim()}
            className="px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            {addingInline ? 'Adding...' : 'Add'}
          </button>
        </form>
      )}

      {/* Search & filters bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search tasks"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, note, or category..."
            className="w-full pl-10 pr-3.5 py-2 rounded-lg text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode !== 'completed' && (
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'pending' | 'completed')}
              className="px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:border-[#2563EB] focus:outline-none"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending only</option>
              <option value="completed">Completed only</option>
            </select>
          )}

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as TaskPriority | 'All')}
            className="px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:border-[#2563EB] focus:outline-none"
          >
            <option value="All">All priorities</option>
            <option value="High">High priority</option>
            <option value="Medium">Medium priority</option>
            <option value="Low">Low priority</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:border-[#2563EB] focus:outline-none"
          >
            <option value="All">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {mode !== 'completed' && (
            <select
              aria-label="Sort tasks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as TaskSortOption)}
              className="px-3 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:border-[#2563EB] focus:outline-none"
            >
              <option value="date-asc">Sort: Date (soonest)</option>
              <option value="date-desc">Sort: Date (newest)</option>
              <option value="priority">Sort: Priority</option>
              <option value="created-desc">Sort: Recently added</option>
            </select>
          )}

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Results count */}
      {!loading && (
        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          Showing {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}
        </p>
      )}

      {/* Task list */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-[78px] rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-dashed border-slate-200 dark:border-slate-800 px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
            {meta.emptyTitle}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">{meta.emptyBody}</p>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Reset filters
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onQuickAdd(defaultDateForMode)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{meta.addLabel}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              todayStr={todayStr}
              dateFormat={dateFormat}
              timeFormat={timeFormat}
              showDate={mode === 'all' || mode === 'completed'}
              onToggleComplete={onToggleComplete}
              onEdit={onEdit}
              onMoveDate={onMoveDate}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
