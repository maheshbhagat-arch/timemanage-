import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  type TaskInput,
  type TaskItem,
  type TaskPriority,
} from '../types';
import {
  addDaysToDateString,
  BLUEPRINT_LIMITS,
  getLocalDateString,
  validateTaskInput,
} from '../utils/taskLogic';

interface TaskModalProps {
  open: boolean;
  editingTask: TaskItem | null;
  defaultDate?: string;
  onClose: () => void;
  onSave: (input: TaskInput, editingTaskId?: string) => Promise<void>;
}

const PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High'];

export function TaskModal({
  open,
  editingTask,
  defaultDate,
  onClose,
  onSave,
}: TaskModalProps) {
  const todayStr = getLocalDateString();
  const yesterdayStr = addDaysToDateString(todayStr, -1);
  const tomorrowStr = addDaysToDateString(todayStr, 1);
  const twoDaysStr = addDaysToDateString(todayStr, 2);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(defaultDate || todayStr);
  const [time, setTime] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [category, setCategory] = useState<string>('Personal');
  const [customCategory, setCustomCategory] = useState('');
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setDate(editingTask.date);
      setTime(editingTask.time);
      setPriority(editingTask.priority);
      const isPreset = (DEFAULT_CATEGORIES as readonly string[]).includes(editingTask.category);
      if (isPreset) {
        setCategory(editingTask.category);
        setUseCustomCategory(false);
        setCustomCategory('');
      } else {
        setCategory('Other');
        setUseCustomCategory(true);
        setCustomCategory(editingTask.category);
      }
    } else {
      setTitle('');
      setDescription('');
      setDate(defaultDate || todayStr);
      setTime('');
      setPriority('Medium');
      setCategory('Personal');
      setUseCustomCategory(false);
      setCustomCategory('');
    }
    setErrors({});
  }, [open, editingTask, defaultDate, todayStr]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalCategory = useCustomCategory ? customCategory.trim() : category;
    const payload: TaskInput = {
      title,
      description,
      date,
      time,
      priority,
      category: finalCategory,
    };
    const validation = validateTaskInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await onSave(payload, editingTask?.id);
      onClose();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Unable to save task.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="animate-modal-in w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2 id="task-modal-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {editingTask ? 'Edit task' : 'New task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close task dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="task-title-input"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Title
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {title.length}/{BLUEPRINT_LIMITS.TITLE_MAX}
              </span>
            </div>
            <input
              id="task-title-input"
              type="text"
              autoFocus
              maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Prepare presentation for client call"
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
            />
            {errors.title && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.title}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="task-desc-input"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Description (optional)
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {description.length}/{BLUEPRINT_LIMITS.DESCRIPTION_MAX}
              </span>
            </div>
            <textarea
              id="task-desc-input"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.DESCRIPTION_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add notes, links, or checklist context..."
              className="w-full px-3.5 py-2.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none resize-none"
            />
            {errors.description && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.description}</p>
            )}
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Quick schedule
            </span>
            <div className="grid grid-cols-4 gap-1.5 mb-3">
              {[
                { label: 'Yesterday', value: yesterdayStr },
                { label: 'Today', value: todayStr },
                { label: 'Tomorrow', value: tomorrowStr },
                { label: 'In 2 days', value: twoDaysStr },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setDate(preset.value)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    date === preset.value
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="task-date-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Date
                </label>
                <input
                  id="task-date-input"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none tabular-nums"
                />
                {errors.date && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.date}</p>
                )}
              </div>
              <div>
                <label
                  htmlFor="task-time-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                >
                  Time (optional)
                </label>
                <input
                  id="task-time-input"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none tabular-nums"
                />
                {errors.time && (
                  <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.time}</p>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Priority
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {PRIORITIES.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      priority === p
                        ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="task-category-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Category
              </label>
              <select
                id="task-category-select"
                value={useCustomCategory ? 'Other' : category}
                onChange={(e) => {
                  if (e.target.value === 'Other') {
                    setUseCustomCategory(true);
                  } else {
                    setUseCustomCategory(false);
                    setCategory(e.target.value);
                  }
                }}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
              >
                {DEFAULT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                <option value="Other">Custom category...</option>
              </select>
            </div>
          </div>

          {useCustomCategory && (
            <div>
              <label
                htmlFor="task-custom-category"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Custom category name
              </label>
              <input
                id="task-custom-category"
                type="text"
                maxLength={BLUEPRINT_LIMITS.CATEGORY_MAX}
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="e.g., Travel, Client Project"
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          )}
          {errors.category && (
            <p className="text-xs text-red-600 dark:text-red-400">{errors.category}</p>
          )}

          {errors.form && (
            <div className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {errors.form}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {saving ? 'Saving...' : editingTask ? 'Save changes' : 'Create task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
