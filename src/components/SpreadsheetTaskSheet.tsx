import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileText,
  GripVertical,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Settings,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Timer,
} from 'lucide-react';
import {
  PENDING_REASON_OPTIONS,
  TASK_COLOR_OPTIONS,
  type ColorTheme,
  type DailySheetRow,
  type OccurrenceStatus,
  type PendingReason,
  type TaskList,
  type TaskTemplate,
} from '../types/workspace';
import { describeSchedule } from '../utils/recurrenceEngine';
import { addDaysToDateString, formatAbsoluteDate } from '../utils/taskLogic';
import { TaskCheckbox } from './TaskCheckbox';
import { ListProgressWidget } from './ListProgressWidget';
import { computeDayStats } from '../utils/recurrenceEngine';
import { exportRowsToCsv, exportRowsToPdf } from '../utils/exporters';

const COLOR_HEX_MAP = new Map<string, string>(TASK_COLOR_OPTIONS.map((c) => [c.id, c.hex]));
const THEME_HEX: Record<ColorTheme, string> = {
  blue: '#2563EB',
  slate: '#334155',
  emerald: '#059669',
  indigo: '#4F46E5',
  teal: '#0D9488',
};

interface SpreadsheetTaskSheetProps {
  activeList: TaskList;
  allLists: TaskList[];
  selectedDate: string;
  todayStr: string;
  rows: DailySheetRow[];
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onSelectList: (listId: string) => void;
  onSelectDate: (dateStr: string) => void;
  onAddQuickTask: (title: string, targetDate: string) => Promise<void>;
  onOpenNewTaskDrawer: () => void;
  onOpenTaskSettings: (task: TaskTemplate) => void;
  onOpenListSettings: (list: TaskList) => void;
  onSetStatus: (row: DailySheetRow, status: OccurrenceStatus, note?: string) => Promise<void>;
  onRenameTask: (task: TaskTemplate, nextTitle: string) => Promise<void>;
  onReorderRows: (orderedTaskIds: string[]) => Promise<void>;
  onCopyFromDate: (sourceDate: string) => Promise<void>;
  onCarryForwardPending: () => Promise<void>;
  onStartFocus?: (task: TaskTemplate) => void;
  onToggleSubtask?: (row: DailySheetRow, subtaskId: string) => Promise<void>;
  onSavePendingReason?: (row: DailySheetRow, reason: PendingReason | undefined) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function SpreadsheetTaskSheet({
  activeList,
  allLists,
  selectedDate,
  todayStr,
  rows,
  fullscreen,
  onToggleFullscreen,
  onSelectList,
  onSelectDate,
  onAddQuickTask,
  onOpenNewTaskDrawer,
  onOpenTaskSettings,
  onOpenListSettings,
  onSetStatus,
  onRenameTask,
  onReorderRows,
  onCopyFromDate,
  onCarryForwardPending,
  onStartFocus,
  onToggleSubtask,
  onSavePendingReason,
  onNotify,
}: SpreadsheetTaskSheetProps) {
  const ds = activeList.displaySettings;
  const listAccent = THEME_HEX[ds.colorTheme] || '#2563EB';
  const yesterdayStr = addDaysToDateString(todayStr, -1);
  const tomorrowStr = addDaysToDateString(todayStr, 1);
  const nextDayStr = addDaysToDateString(todayStr, 2);

  const [newRowTitle, setNewRowTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [noteRowId, setNoteRowId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [expandedSubtasksId, setExpandedSubtasksId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [copyDatePicker, setCopyDatePicker] = useState(yesterdayStr);
  const [showCopyMenu, setShowCopyMenu] = useState(false);

  const stats = computeDayStats(rows);
  const pendingCount = rows.filter((r) => r.status === 'pending').length;

  const rowPadClass =
    ds.tableDensity === 'dense' || ds.rowSpacing === 'compact'
      ? 'py-2'
      : ds.tableDensity === 'relaxed' || ds.rowSpacing === 'spacious'
        ? 'py-4'
        : 'py-3';

  const textSizeClass =
    ds.fontSize === 'sm' ? 'text-xs' : ds.fontSize === 'lg' ? 'text-base' : 'text-sm';

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newRowTitle.trim();
    if (!trimmed) return;
    setAdding(true);
    try {
      await onAddQuickTask(trimmed, selectedDate);
      setNewRowTitle('');
    } finally {
      setAdding(false);
    }
  };

  const commitInlineRename = async (task: TaskTemplate) => {
    const trimmed = editingTitle.trim();
    setEditingTaskId(null);
    if (!trimmed || trimmed === task.title) return;
    await onRenameTask(task, trimmed);
  };

  const moveRow = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const ids = rows.map((r) => r.task.taskId);
    const [item] = ids.splice(index, 1);
    ids.splice(target, 0, item);
    await onReorderRows(ids);
  };

  const handleDrop = async (targetTaskId: string) => {
    if (!draggedId || draggedId === targetTaskId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const ids = rows.map((r) => r.task.taskId);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetTaskId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    setDraggedId(null);
    setDragOverId(null);
    await onReorderRows(ids);
  };

  return (
    <div className={fullscreen ? 'fixed inset-0 z-40 overflow-y-auto bg-[#F6F8FB] dark:bg-[#0B1120] p-4 sm:p-6' : 'space-y-5'}>
      {/* List selector tabs & actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {allLists
            .filter((l) => !l.isArchived)
            .map((list) => {
              const active = list.listId === activeList.listId;
              return (
                <button
                  key={list.listId}
                  type="button"
                  onClick={() => onSelectList(list.listId)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {list.name}
                </button>
              );
            })}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenListSettings(activeList)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>List settings</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportRowsToCsv(activeList.name, selectedDate, rows);
              onNotify('success', 'Exported CSV sheet.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportRowsToPdf(activeList.name, selectedDate, rows);
              onNotify('success', 'Exported PDF sheet.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={fullscreen ? 'Exit fullscreen task mode' : 'Enter fullscreen task mode'}
            className="p-1.5 rounded-lg bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Date Navigation Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-4 py-3 mb-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectDate(addDaysToDateString(selectedDate, -1))}
            aria-label="Previous day"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          {[
            { label: 'Yesterday', value: yesterdayStr },
            { label: 'Today', value: todayStr },
            { label: 'Tomorrow', value: tomorrowStr },
            { label: 'Next day', value: nextDayStr },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onSelectDate(preset.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                selectedDate === preset.value
                  ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/45 text-[#1D4ED8] dark:text-[#93C5FD]'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onSelectDate(addDaysToDateString(selectedDate, 1))}
            aria-label="Next day"
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Pick task sheet date"
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) onSelectDate(e.target.value);
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums"
          />
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCopyMenu((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy / Carry</span>
            </button>
            {showCopyMenu && (
              <div className="absolute right-0 mt-1.5 z-20 w-64 rounded-xl bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700 shadow-xl p-3 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCopyMenu(false);
                    onCopyFromDate(yesterdayStr);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Copy yesterday&apos;s tasks here
                </button>
                <div className="flex items-center gap-1.5 px-1">
                  <input
                    type="date"
                    value={copyDatePicker}
                    onChange={(e) => setCopyDatePicker(e.target.value)}
                    className="flex-1 px-2 py-1.5 rounded-md text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowCopyMenu(false);
                      onCopyFromDate(copyDatePicker);
                    }}
                    className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#2563EB] text-white cursor-pointer"
                  >
                    Copy
                  </button>
                </div>
                {pendingCount > 0 && selectedDate <= todayStr && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCopyMenu(false);
                      onCarryForwardPending();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                  >
                    Carry {pendingCount} pending task{pendingCount === 1 ? '' : 's'} to tomorrow
                  </button>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenNewTaskDrawer}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add task</span>
          </button>
        </div>
      </div>

      {/* Main split: Spreadsheet Table + Per-List Live Progress Graph */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/50">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeList.name} · {formatAbsoluteDate(selectedDate, 'MMM d, yyyy')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Drag rows to reorder · Double-click task name to edit inline · Click gear for Sunday &amp; repeat rules
              </p>
            </div>
            {ds.showCompletionPercent && (
              <span className="text-xs font-semibold tabular-nums whitespace-nowrap" style={{ color: listAccent }}>
                {stats.completionPercent}% done
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table
              className={`w-full border-collapse text-left ${
                ds.tableLayout === 'grid' ? '[&_th]:border-r [&_td]:border-r [&_th:last-child]:border-r-0 [&_td:last-child]:border-r-0 [&_th]:border-slate-200/70 dark:[&_th]:border-slate-800 [&_td]:border-slate-200/70 dark:[&_td]:border-slate-800' : ''
              }`}
            >
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {ds.showSerialNumber && (
                    <th className="py-2.5 pl-3 pr-2 w-16 text-center whitespace-nowrap">SN</th>
                  )}
                  <th className="py-2.5 px-3">TASK NAME</th>
                  {ds.showPriority && (
                    <th className="py-2.5 px-3 w-24 hidden sm:table-cell whitespace-nowrap">PRIORITY</th>
                  )}
                  {ds.showTime && (
                    <th className="py-2.5 px-3 w-24 hidden md:table-cell whitespace-nowrap">TIME</th>
                  )}
                  <th className="py-2.5 px-3 w-24 text-center whitespace-nowrap">DONE</th>
                  <th className="py-2.5 pl-2 pr-3 w-28 text-center whitespace-nowrap">SETTINGS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 px-6 text-center">
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                        No tasks scheduled on {formatAbsoluteDate(selectedDate, 'MMM d, yyyy')}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Add a row below or adjust a task&apos;s Sunday/weekday schedule in Settings.
                      </p>
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => {
                    const cbStyle =
                      row.task.checkboxStyleOverride && row.task.checkboxStyleOverride !== 'inherit'
                        ? row.task.checkboxStyleOverride
                        : ds.checkboxStyle;
                    const accentHex = COLOR_HEX_MAP.get(row.task.color) || listAccent;
                    const isSkipped = row.status === 'skipped';
                    const isCompleted = row.status === 'completed';

                    return (
                      <tr
                        key={row.task.taskId}
                        draggable
                        onDragStart={() => setDraggedId(row.task.taskId)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverId(row.task.taskId);
                        }}
                        onDragLeave={() => setDragOverId(null)}
                        onDrop={() => handleDrop(row.task.taskId)}
                        className={`group transition-colors ${
                          dragOverId === row.task.taskId
                            ? 'bg-blue-50 dark:bg-blue-950/35'
                            : ds.tableLayout === 'striped' && idx % 2 === 1
                              ? 'bg-slate-50/60 dark:bg-slate-900/35'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/35'
                        }`}
                      >
                        {ds.showSerialNumber && (
                          <td className={`${rowPadClass} pl-2 pr-2 text-center font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap`}>
                            <div className="inline-flex items-center gap-1">
                              <GripVertical className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 cursor-grab hidden sm:block" />
                              <span>{String(idx + 1).padStart(2, '0')}</span>
                            </div>
                          </td>
                        )}

                        <td className={`${rowPadClass} px-3 min-w-[200px]`}>
                          {editingTaskId === row.task.taskId ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onBlur={() => commitInlineRename(row.task)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineRename(row.task);
                                if (e.key === 'Escape') setEditingTaskId(null);
                              }}
                              className="w-full px-2 py-1 rounded-md text-sm bg-white dark:bg-slate-900 border border-[#2563EB] text-slate-900 dark:text-slate-100 focus:outline-none"
                            />
                          ) : (
                            <div
                              onDoubleClick={() => {
                                setEditingTaskId(row.task.taskId);
                                setEditingTitle(row.task.title);
                              }}
                              className="cursor-text"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: accentHex }}
                                  aria-hidden="true"
                                />
                                <span
                                  className={`${textSizeClass} font-medium ${
                                    isCompleted
                                      ? 'line-through text-slate-400 dark:text-slate-500'
                                      : isSkipped
                                        ? 'italic text-amber-700 dark:text-amber-400'
                                        : 'text-slate-900 dark:text-slate-100'
                                  }`}
                                >
                                  {row.task.title}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 pl-4">
                                <span>
                                  {describeSchedule(row.task)}
                                  {row.task.estimatedMinutes ? ` · ${row.task.estimatedMinutes}m` : ''}
                                  {row.isOverdue ? ' · Overdue' : ''}
                                  {row.isHistoricalOrphan ? ' · Archived history' : ''}
                                  {row.occurrence?.completionNote ? ` · Note: ${row.occurrence.completionNote}` : ''}
                                </span>
                                {row.task.subtasks && row.task.subtasks.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedSubtasksId((cur) =>
                                        cur === row.task.taskId ? null : row.task.taskId
                                      )
                                    }
                                    className="font-mono text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                                  >
                                    {(row.occurrence?.completedSubtaskIds ?? []).filter((id) =>
                                      row.task.subtasks?.some((s) => s.id === id)
                                    ).length}
                                    /{row.task.subtasks.length} steps
                                  </button>
                                )}
                              </div>
                              {isCompleted && row.occurrence?.aiMotivation && (
                                <p className="mt-1 pl-4 text-[11px] text-[#1D4ED8] dark:text-[#93C5FD] flex items-start gap-1 leading-snug">
                                  <Sparkles className="w-3 h-3 shrink-0 mt-0.5" />
                                  <span>{row.occurrence.aiMotivation}</span>
                                </p>
                              )}
                            </div>
                          )}

                          {/* Expandable subtasks checklist */}
                          {expandedSubtasksId === row.task.taskId &&
                            row.task.subtasks &&
                            row.task.subtasks.length > 0 && (
                              <div className="mt-2 pl-4 space-y-1">
                                {row.task.subtasks.map((st) => {
                                  const checked = (row.occurrence?.completedSubtaskIds ?? []).includes(st.id);
                                  return (
                                    <label
                                      key={st.id}
                                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => onToggleSubtask?.(row, st.id)}
                                        className="accent-[#2563EB] w-3.5 h-3.5"
                                      />
                                      <span className={checked ? 'line-through text-slate-400' : ''}>
                                        {st.title}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}

                          {noteRowId === row.task.taskId && (
                            <div className="mt-2 pl-4 space-y-2">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Add completion note for this date..."
                                  value={noteDraft}
                                  onChange={(e) => setNoteDraft(e.target.value)}
                                  className="flex-1 px-2.5 py-1 rounded-md text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onSetStatus(row, row.status, noteDraft);
                                    setNoteRowId(null);
                                  }}
                                  className="px-2.5 py-1 rounded-md text-xs font-medium bg-[#2563EB] text-white cursor-pointer"
                                >
                                  Save
                                </button>
                              </div>
                              {!isCompleted && onSavePendingReason && (
                                <select
                                  aria-label="Reason task is pending"
                                  value={row.occurrence?.pendingReason || ''}
                                  onChange={(e) =>
                                    onSavePendingReason(
                                      row,
                                      (e.target.value || undefined) as PendingReason | undefined
                                    )
                                  }
                                  className="px-2 py-1 rounded-md text-[11px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                                >
                                  <option value="">Pending reason (optional)</option>
                                  {PENDING_REASON_OPTIONS.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          )}
                        </td>

                        {ds.showPriority && (
                          <td className={`${rowPadClass} px-3 hidden sm:table-cell text-xs whitespace-nowrap`}>
                            <span
                              className={
                                row.task.priority === 'High'
                                  ? 'text-red-600 dark:text-red-400 font-medium'
                                  : row.task.priority === 'Medium'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {row.task.priority}
                            </span>
                          </td>
                        )}

                        {ds.showTime && (
                          <td className={`${rowPadClass} px-3 hidden md:table-cell text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap`}>
                            {row.task.reminderTime || '—'}
                          </td>
                        )}

                        <td className={`${rowPadClass} px-3 text-center`}>
                          <div className="inline-flex items-center justify-center">
                            <TaskCheckbox
                              status={row.status}
                              styleVariant={cbStyle}
                              accentHex={accentHex}
                              label={
                                isCompleted
                                  ? `Unmark "${row.task.title}" on ${selectedDate}`
                                  : `Mark "${row.task.title}" done on ${selectedDate}`
                              }
                              onToggle={() =>
                                onSetStatus(row, isCompleted ? 'pending' : 'completed')
                              }
                            />
                          </div>
                        </td>

                        <td className={`${rowPadClass} pl-2 pr-3 text-center whitespace-nowrap`}>
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => moveRow(idx, -1)}
                              disabled={idx === 0}
                              aria-label={`Move "${row.task.title}" up`}
                              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer hidden sm:inline-flex"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveRow(idx, 1)}
                              disabled={idx === rows.length - 1}
                              aria-label={`Move "${row.task.title}" down`}
                              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer hidden sm:inline-flex"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNoteRowId(noteRowId === row.task.taskId ? null : row.task.taskId);
                                setNoteDraft(row.occurrence?.completionNote || '');
                              }}
                              aria-label={`Note for "${row.task.title}"`}
                              title="Completion note"
                              className="p-1 rounded text-slate-400 hover:text-[#2563EB] cursor-pointer"
                            >
                              <StickyNote className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSetStatus(row, isSkipped ? 'pending' : 'skipped')
                              }
                              aria-label={isSkipped ? `Restore skipped "${row.task.title}"` : `Skip "${row.task.title}"`}
                              title={isSkipped ? 'Restore skipped' : 'Skip for this date'}
                              className={`p-1 rounded cursor-pointer ${
                                isSkipped
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-400 hover:text-amber-600'
                              }`}
                            >
                              {isSkipped ? <RotateCcw className="w-3.5 h-3.5" /> : <SkipForward className="w-3.5 h-3.5" />}
                            </button>
                            {onStartFocus && (
                              <button
                                type="button"
                                onClick={() => onStartFocus(row.task)}
                                aria-label={`Start focus timer for "${row.task.title}"`}
                                title="Start optional Focus timer"
                                className="p-1 rounded text-slate-400 hover:text-[#2563EB] cursor-pointer"
                              >
                                <Timer className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenTaskSettings(row.task)}
                              aria-label={`Settings for "${row.task.title}"`}
                              title="Task schedule & settings"
                              className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Settings className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Inline Add Row footer */}
          <form
            onSubmit={handleQuickAdd}
            className="flex items-center gap-2.5 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40"
          >
            <Plus className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              aria-label="Add new task row"
              value={newRowTitle}
              onChange={(e) => setNewRowTitle(e.target.value)}
              maxLength={160}
              placeholder="Add a new task row and press Enter..."
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={adding || !newRowTitle.trim()}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              {adding ? 'Adding...' : 'Add Row'}
            </button>
          </form>
        </div>

        {/* Live Per-List Progress Graph */}
        <div className="xl:col-span-4 space-y-4">
          <ListProgressWidget
            title={activeList.name}
            subtitle={`Progress for ${formatAbsoluteDate(selectedDate, 'MMM d, yyyy')}`}
            stats={stats}
            graphStyle={ds.graphStyle}
            colorTheme={ds.colorTheme}
            showPercent={ds.showCompletionPercent}
          />
          <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
            <p className="font-semibold text-slate-900 dark:text-slate-100">Keyboard shortcuts</p>
            <p><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">N</kbd> New task drawer</p>
            <p><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">[</kbd> / <kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">]</kbd> Prev / next day</p>
            <p><kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">T</kbd> Jump to Today · <kbd className="font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px]">F</kbd> Fullscreen</p>
          </div>
        </div>
      </div>
    </div>
  );
}
