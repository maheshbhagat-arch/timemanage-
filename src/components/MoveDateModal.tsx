import { useEffect, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import type { TaskItem } from '../types';
import { addDaysToDateString, getLocalDateString } from '../utils/taskLogic';

interface MoveDateModalProps {
  task: TaskItem | null;
  onClose: () => void;
  onMove: (task: TaskItem, date: string, time: string) => Promise<void>;
}

export function MoveDateModal({ task, onClose, onMove }: MoveDateModalProps) {
  const todayStr = getLocalDateString();
  const tomorrowStr = addDaysToDateString(todayStr, 1);
  const nextWeekStr = addDaysToDateString(todayStr, 7);

  const [date, setDate] = useState(todayStr);
  const [time, setTime] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (task) {
      setDate(task.date);
      setTime(task.time);
      setError('');
    }
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, saving, onClose]);

  if (!task) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) {
      setError('Choose a target date.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onMove(task, date, time);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reschedule task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-date-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="animate-modal-in w-full max-w-md rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-1">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-5 h-5 text-[#2563EB] dark:text-[#60A5FA]" />
            <h2 id="move-date-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Move task
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reschedule dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5 truncate">
          {task.title}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Today', value: todayStr },
              { label: 'Tomorrow', value: tomorrowStr },
              { label: 'Next week', value: nextWeekStr },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setDate(opt.value)}
                className={`py-2 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  date === opt.value
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="move-task-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Date
              </label>
              <input
                id="move-task-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
                required
              />
            </div>
            <div>
              <label
                htmlFor="move-task-time"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Time (optional)
              </label>
              <input
                id="move-task-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Moving...' : 'Save new date'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
