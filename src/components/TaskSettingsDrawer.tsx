import { useEffect, useState } from 'react';
import { Archive, Copy, Plus, Trash2, X } from 'lucide-react';
import {
  TASK_COLOR_OPTIONS,
  WEEKDAY_LABELS,
  type CheckboxStyleOverride,
  type PersonalGoal,
  type RecurrenceType,
  type SubtaskCompletionRule,
  type SubtaskItem,
  type SundayRule,
  type TaskPriority,
  type TaskTemplate,
} from '../types/workspace';
import { describeSchedule } from '../utils/recurrenceEngine';

interface TaskSettingsDrawerProps {
  task: TaskTemplate | null;
  open: boolean;
  defaultDate: string;
  goals?: PersonalGoal[];
  onClose: () => void;
  onSave: (
    updates: Omit<TaskTemplate, 'taskId' | 'listId' | 'userId' | 'isArchived' | 'isDeleted' | 'deletedAt' | 'createdAt' | 'updatedAt'>,
    taskId?: string
  ) => Promise<void>;
  onDuplicate?: (task: TaskTemplate) => void;
  onArchive?: (task: TaskTemplate) => void;
  onDelete?: (task: TaskTemplate) => void;
}

const CATEGORIES = ['Routine', 'Study', 'Work', 'Fitness', 'Personal', 'Finance', 'Reading', 'Project'];

export function TaskSettingsDrawer({
  task,
  open,
  defaultDate,
  goals = [],
  onClose,
  onSave,
  onDuplicate,
  onArchive,
  onDelete,
}: TaskSettingsDrawerProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [category, setCategory] = useState('Routine');
  const [color, setColor] = useState('blue');
  const [checkboxStyleOverride, setCheckboxStyleOverride] = useState<CheckboxStyleOverride>('inherit');

  // Independent schedule & Sunday state
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>('daily');
  const [sundayRule, setSundayRule] = useState<SundayRule>('holiday');
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [repeatInterval, setRepeatInterval] = useState(1);
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState('');

  // Independent reminders
  const [reminderTime, setReminderTime] = useState('');
  const [notificationEnabled, setNotificationEnabled] = useState(true);
  const [reminderLeadMinutes, setReminderLeadMinutes] = useState(10);

  // Life OS optional fields
  const [estimatedMinutes, setEstimatedMinutes] = useState<string>('');
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [subtaskRule, setSubtaskRule] = useState<SubtaskCompletionRule>('manual');
  const [goalId, setGoalId] = useState('');
  const [isInbox, setIsInbox] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setNotes(task.notes);
      setPriority(task.priority);
      setCategory(task.category);
      setColor(task.color || 'blue');
      setCheckboxStyleOverride(task.checkboxStyleOverride || 'inherit');
      setRecurrenceType(task.recurrenceType);
      setSundayRule(task.sundayRule);
      setSelectedWeekdays(task.selectedWeekdays.length > 0 ? task.selectedWeekdays : [1, 2, 3, 4, 5, 6]);
      setRepeatInterval(task.repeatInterval || 1);
      setStartDate(task.startDate);
      setEndDate(task.endDate || '');
      setReminderTime(task.reminderTime || '');
      setNotificationEnabled(task.notificationEnabled);
      setReminderLeadMinutes(task.reminderLeadMinutes ?? 10);
      setEstimatedMinutes(task.estimatedMinutes ? String(task.estimatedMinutes) : '');
      setSubtasks(task.subtasks ?? []);
      setSubtaskRule(task.subtaskRule || 'manual');
      setGoalId(task.goalId || '');
      setIsInbox(Boolean(task.isInbox));
    } else {
      setTitle('');
      setDescription('');
      setNotes('');
      setPriority('Medium');
      setCategory('Routine');
      setColor('blue');
      setCheckboxStyleOverride('inherit');
      setRecurrenceType('daily');
      setSundayRule('holiday');
      setSelectedWeekdays([1, 2, 3, 4, 5, 6]);
      setRepeatInterval(1);
      setStartDate(defaultDate);
      setEndDate('');
      setReminderTime('');
      setNotificationEnabled(true);
      setReminderLeadMinutes(10);
      setEstimatedMinutes('');
      setSubtasks([]);
      setSubtaskRule('manual');
      setGoalId('');
      setIsInbox(false);
    }
    setNewSubtaskTitle('');
    setError('');
  }, [open, task, defaultDate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  if (!open) return null;

  const toggleWeekday = (day: number) => {
    setSelectedWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
    if (day === 0) {
      setSundayRule('manual');
    }
  };

  const applySundayRule = (rule: SundayRule) => {
    setSundayRule(rule);
    if (rule === 'holiday') {
      setSelectedWeekdays((prev) => prev.filter((d) => d !== 0));
    } else if (rule === 'include') {
      setSelectedWeekdays((prev) => (prev.includes(0) ? prev : [...prev, 0]));
    } else if (rule === 'sunday_only') {
      setSelectedWeekdays([0]);
    }
  };

  const previewSchedule = describeSchedule({
    ...(task ?? ({} as TaskTemplate)),
    recurrenceType,
    sundayRule,
    selectedWeekdays,
    repeatInterval,
    startDate,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Task name is required.');
      return;
    }
    if (!startDate) {
      setError('Start date is required.');
      return;
    }
    if (endDate && endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          title: title.trim(),
          description,
          notes,
          priority,
          category,
          color,
          checkboxStyleOverride,
          recurrenceType,
          selectedWeekdays,
          sundayRule,
          repeatInterval,
          startDate,
          endDate,
          reminderTime,
          notificationEnabled,
          reminderLeadMinutes,
          estimatedMinutes: estimatedMinutes.trim() ? Math.max(5, Math.min(720, Number(estimatedMinutes) || 0)) : undefined,
          subtasks: subtasks.length > 0 ? subtasks : undefined,
          subtaskRule: subtasks.length > 0 ? subtaskRule : 'manual',
          goalId: goalId || undefined,
          isInbox,
          sortOrder: task?.sortOrder ?? 999,
        },
        task?.taskId
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-settings-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-md h-full bg-white dark:bg-[#0F172A] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div>
            <h2 id="task-settings-title" className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {task ? 'Task settings' : 'Add task'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {previewSchedule}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task settings drawer"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Core details */}
          <div className="space-y-3">
            <div>
              <label htmlFor="ts-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Task name
              </label>
              <input
                id="ts-title"
                type="text"
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Morning Study"
                className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ts-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Description
              </label>
              <textarea
                id="ts-desc"
                rows={2}
                maxLength={1500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional goal or context..."
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 resize-none focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Independent task schedule
            </h3>

            <div>
              <label htmlFor="ts-recurrence" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Recurrence
              </label>
              <select
                id="ts-recurrence"
                value={recurrenceType}
                onChange={(e) => setRecurrenceType(e.target.value as RecurrenceType)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
              >
                <option value="once">One-time task</option>
                <option value="daily">Repeat every day</option>
                <option value="weekdays">Repeat on selected weekdays</option>
                <option value="weekly">Repeat every week</option>
                <option value="custom">Custom schedule</option>
              </select>
            </div>

            {recurrenceType !== 'once' && (
              <>
                {/* Independent Sunday setting */}
                <div>
                  <span className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                    Sunday rule (only for this task)
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { id: 'holiday' as SundayRule, label: 'Sunday off (holiday)' },
                      { id: 'include' as SundayRule, label: 'Include Sunday' },
                      { id: 'sunday_only' as SundayRule, label: 'Sunday only' },
                      { id: 'manual' as SundayRule, label: 'Manual weekdays' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => applySundayRule(opt.id)}
                        className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer text-left ${
                          sundayRule === opt.id
                            ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/45 border-[#2563EB] text-[#1D4ED8] dark:text-[#93C5FD]'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Weekday toggles */}
                <div>
                  <span className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                    Active weekdays
                  </span>
                  <div className="grid grid-cols-7 gap-1">
                    {WEEKDAY_LABELS.map((wd) => {
                      const on =
                        sundayRule === 'sunday_only'
                          ? wd.value === 0
                          : wd.value === 0 && sundayRule === 'holiday'
                            ? false
                            : selectedWeekdays.includes(wd.value);
                      return (
                        <button
                          key={wd.value}
                          type="button"
                          onClick={() => toggleWeekday(wd.value)}
                          title={`${wd.long}: ${on ? 'ON' : 'OFF'}`}
                          className={`py-2 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                            on
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'
                          }`}
                        >
                          {wd.short}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(recurrenceType === 'daily' || recurrenceType === 'weekly' || recurrenceType === 'custom') && (
                  <div className="flex items-center gap-3">
                    <label htmlFor="ts-interval" className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      Repeat every
                    </label>
                    <input
                      id="ts-interval"
                      type="number"
                      min={1}
                      max={365}
                      value={repeatInterval}
                      onChange={(e) => setRepeatInterval(Math.max(1, Number(e.target.value) || 1))}
                      className="w-20 px-2.5 py-1.5 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums"
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {recurrenceType === 'weekly' ? 'week(s)' : 'day(s)'}
                    </span>
                  </div>
                )}
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ts-start" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Start date
                </label>
                <input
                  id="ts-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="ts-end" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  End date (optional)
                </label>
                <input
                  id="ts-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Priority, Category, Colour, Checkbox Style */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Appearance &amp; priority
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ts-priority" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Priority
                </label>
                <select
                  id="ts-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
              <div>
                <label htmlFor="ts-category" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Category
                </label>
                <select
                  id="ts-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
                Task accent colour
              </span>
              <div className="flex items-center gap-2">
                {TASK_COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setColor(opt.id)}
                    aria-label={`Color ${opt.label}`}
                    style={{ backgroundColor: opt.hex }}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                      color === opt.id ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : 'opacity-80 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="ts-cb" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Checkbox appearance (optional override)
              </label>
              <select
                id="ts-cb"
                value={checkboxStyleOverride}
                onChange={(e) => setCheckboxStyleOverride(e.target.value as CheckboxStyleOverride)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="inherit">Use list default style</option>
                <option value="square">Square checkbox</option>
                <option value="circle">Circular checkbox</option>
                <option value="minimal">Minimal tick</option>
                <option value="toggle">Toggle switch</option>
              </select>
            </div>
          </div>

          {/* Reminders */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Reminder &amp; notification
              </h3>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notificationEnabled}
                  onChange={(e) => setNotificationEnabled(e.target.checked)}
                  className="accent-[#2563EB] w-4 h-4"
                />
                ON
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ts-time" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Reminder time
                </label>
                <input
                  id="ts-time"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="ts-lead" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Lead time (min)
                </label>
                <input
                  id="ts-lead"
                  type="number"
                  min={0}
                  max={1440}
                  value={reminderLeadMinutes}
                  onChange={(e) => setReminderLeadMinutes(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Life OS: Duration, Subtasks, Goal & Inbox */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Focus, checklist &amp; goal link
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ts-est" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Est. duration (min)
                </label>
                <input
                  id="ts-est"
                  type="number"
                  min={5}
                  max={720}
                  step={5}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                  placeholder="e.g. 45"
                  className="w-full px-2.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="ts-goal" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                  Linked goal
                </label>
                <select
                  id="ts-goal"
                  value={goalId}
                  onChange={(e) => setGoalId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value="">None</option>
                  {goals.map((g) => (
                    <option key={g.goalId} value={g.goalId}>
                      {g.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Subtasks mini checklist */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  Subtasks / mini checklist ({subtasks.length})
                </span>
                {subtasks.length > 0 && (
                  <select
                    aria-label="Subtask completion rule"
                    value={subtaskRule}
                    onChange={(e) => setSubtaskRule(e.target.value as SubtaskCompletionRule)}
                    className="px-2 py-1 rounded-md text-[11px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    <option value="manual">Manual tick</option>
                    <option value="auto_complete">Auto-complete when all done</option>
                    <option value="require_subtasks">Require subtasks first</option>
                  </select>
                )}
              </div>

              {subtasks.length > 0 && (
                <div className="space-y-1.5">
                  {subtasks.map((st) => (
                    <div key={st.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={st.title}
                        onChange={(e) =>
                          setSubtasks((prev) =>
                            prev.map((x) => (x.id === st.id ? { ...x, title: e.target.value } : x))
                          )
                        }
                        className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => setSubtasks((prev) => prev.filter((x) => x.id !== st.id))}
                        aria-label={`Remove subtask ${st.title}`}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const val = newSubtaskTitle.trim();
                      if (!val) return;
                      setSubtasks((prev) => [
                        ...prev,
                        { id: `sub_${Date.now().toString(36)}_${prev.length}`, title: val },
                      ]);
                      setNewSubtaskTitle('');
                    }
                  }}
                  placeholder="Add mini step and press +..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = newSubtaskTitle.trim();
                    if (!val) return;
                    setSubtasks((prev) => [
                      ...prev,
                      { id: `sub_${Date.now().toString(36)}_${prev.length}`, title: val },
                    ]);
                    setNewSubtaskTitle('');
                  }}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  aria-label="Add subtask"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={isInbox}
                onChange={(e) => setIsInbox(e.target.checked)}
                className="accent-[#2563EB] w-3.5 h-3.5"
              />
              <span>Keep in Inbox (unscheduled)</span>
            </label>
          </div>

          {/* Notes */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
            <label htmlFor="ts-notes" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Optional notes
            </label>
            <textarea
              id="ts-notes"
              rows={2}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Chapters, links, or details..."
              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 resize-none focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {task && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex flex-wrap items-center gap-2">
              {onDuplicate && (
                <button
                  type="button"
                  onClick={() => {
                    onDuplicate(task);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Duplicate
                </button>
              )}
              {onArchive && (
                <button
                  type="button"
                  onClick={() => {
                    onArchive(task);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" /> Archive
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(task);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 dark:bg-red-950/35 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Trash
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
        </form>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={(e) => {
              const form = e.currentTarget.closest('div')?.previousElementSibling as HTMLFormElement | null;
              form?.requestSubmit();
            }}
            disabled={saving}
            className="px-5 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : task ? 'Save settings' : 'Add to sheet'}
          </button>
        </div>
      </div>
    </div>
  );
}
