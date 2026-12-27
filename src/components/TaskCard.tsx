import { useState } from 'react';
import { CalendarDays, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import type { DateFormatOption, TaskItem, TimeFormatOption } from '../types';
import {
  formatDateDisplay,
  formatTimeDisplay,
  isTaskOverdue,
} from '../utils/taskLogic';

interface TaskCardProps {
  task: TaskItem;
  todayStr: string;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  onToggleComplete: (task: TaskItem) => void;
  onEdit: (task: TaskItem) => void;
  onMoveDate: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
  onRestore?: (task: TaskItem) => void;
  onPermanentDelete?: (task: TaskItem) => void;
  showDate?: boolean;
  compact?: boolean;
}

export function TaskCard({
  task,
  todayStr,
  dateFormat,
  timeFormat,
  onToggleComplete,
  onEdit,
  onMoveDate,
  onDelete,
  onRestore,
  onPermanentDelete,
  showDate = true,
  compact = false,
}: TaskCardProps) {
  const [animating, setAnimating] = useState(false);
  const overdue = isTaskOverdue(task, todayStr);
  const formattedDate = formatDateDisplay(task.date, dateFormat, todayStr);
  const formattedTime = formatTimeDisplay(task.time, timeFormat);

  const priorityClass =
    task.priority === 'High'
      ? 'text-red-600 dark:text-red-400 font-medium'
      : task.priority === 'Medium'
        ? 'text-amber-700 dark:text-amber-400 font-medium'
        : 'text-slate-500 dark:text-slate-400';

  const handleToggle = () => {
    setAnimating(true);
    setTimeout(() => setAnimating(false), 260);
    onToggleComplete(task);
  };

  return (
    <article
      className={`group flex items-start gap-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors ${
        compact ? 'px-3.5 py-3' : 'px-4 py-3.5'
      } ${task.isCompleted ? 'opacity-75' : ''}`}
    >
      {!task.isDeleted && (
        <button
          type="button"
          onClick={handleToggle}
          aria-pressed={task.isCompleted}
          aria-label={
            task.isCompleted
              ? `Mark "${task.title}" as pending`
              : `Mark "${task.title}" as completed`
          }
          className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            task.isCompleted
              ? 'bg-[#2563EB] border-[#2563EB] text-white'
              : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 hover:border-[#2563EB]'
          } ${animating ? 'animate-check-pop' : ''}`}
        >
          {task.isCompleted && (
            <svg
              viewBox="0 0 16 16"
              fill="none"
              className={`w-3.5 h-3.5 ${animating ? 'animate-check-draw' : ''}`}
              aria-hidden="true"
            >
              <path
                d="M3.5 8.5L6.5 11.5L12.5 4.5"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </button>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3
            className={`text-sm sm:text-[15px] font-medium leading-snug break-words ${
              task.isCompleted
                ? 'line-through text-slate-400 dark:text-slate-500'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {task.title}
          </h3>

          {/* Action buttons */}
          <div className="flex items-center gap-0.5 shrink-0 opacity-90 sm:opacity-60 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
            {task.isDeleted ? (
              <>
                {onRestore && (
                  <button
                    type="button"
                    onClick={() => onRestore(task)}
                    aria-label={`Restore "${task.title}"`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                )}
                {onPermanentDelete && (
                  <button
                    type="button"
                    onClick={() => onPermanentDelete(task)}
                    aria-label={`Permanently delete "${task.title}"`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onMoveDate(task)}
                  aria-label={`Move "${task.title}" to another date`}
                  title="Move date"
                  className="p-1.5 rounded-md text-slate-400 hover:text-[#2563EB] dark:hover:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(task)}
                  aria-label={`Edit "${task.title}"`}
                  title="Edit task"
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(task)}
                  aria-label={`Move "${task.title}" to trash`}
                  title="Move to trash"
                  className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {task.description && !compact && (
          <p
            className={`mt-1 text-xs sm:text-[13px] leading-relaxed line-clamp-2 ${
              task.isCompleted
                ? 'text-slate-400 dark:text-slate-500'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {task.description}
          </p>
        )}

        {/* Quiet unboxed metadata row */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {showDate && (
            <span className={`tabular-nums ${overdue ? 'text-red-600 dark:text-red-400 font-medium' : ''}`}>
              {overdue ? `Overdue · ${formattedDate}` : formattedDate}
            </span>
          )}
          {showDate && formattedTime && <span aria-hidden="true">·</span>}
          {formattedTime && <span className="tabular-nums">{formattedTime}</span>}
          {(showDate || formattedTime) && <span aria-hidden="true">·</span>}
          <span className={priorityClass}>{task.priority} priority</span>
          <span aria-hidden="true">·</span>
          <span>{task.category}</span>
        </div>
      </div>
    </article>
  );
}
