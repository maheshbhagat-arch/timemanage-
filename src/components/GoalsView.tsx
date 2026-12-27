import { useState } from 'react';
import { CheckCircle2, Plus, Target, Trash2 } from 'lucide-react';
import type {
  GoalHorizon,
  GoalMilestone,
  PersonalGoal,
  TaskPriority,
  TaskTemplate,
} from '../types/workspace';

interface GoalsViewProps {
  goals: PersonalGoal[];
  allTasks: TaskTemplate[];
  todayStr: string;
  onCreateGoal: (input: Omit<PersonalGoal, 'goalId' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateGoal: (
    goalId: string,
    updates: Partial<Omit<PersonalGoal, 'goalId' | 'userId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteGoal: (goal: PersonalGoal) => void;
}

const HORIZONS: Array<{ id: GoalHorizon; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'long_term', label: 'Long-term' },
];

export function GoalsView({
  goals,
  allTasks,
  todayStr,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
}: GoalsViewProps) {
  const [title, setTitle] = useState('');
  const [horizon, setHorizon] = useState<GoalHorizon>('monthly');
  const [priority, setPriority] = useState<TaskPriority>('High');
  const [targetDate, setTargetDate] = useState('');
  const [filterHorizon, setFilterHorizon] = useState<GoalHorizon | 'all'>('all');
  const [milestoneDrafts, setMilestoneDrafts] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      await onCreateGoal({
        title: title.trim(),
        description: '',
        horizon,
        category: 'Personal',
        priority,
        startDate: todayStr,
        targetDate: targetDate || todayStr,
        status: 'active',
        progressPercent: 0,
        milestones: [],
        notes: '',
      });
      setTitle('');
      setTargetDate('');
    } finally {
      setCreating(false);
    }
  };

  const addMilestone = async (goal: PersonalGoal) => {
    const text = (milestoneDrafts[goal.goalId] || '').trim();
    if (!text) return;
    const next: GoalMilestone[] = [
      ...goal.milestones,
      { id: `ms_${Date.now().toString(36)}`, title: text, done: false },
    ];
    const done = next.filter((m) => m.done).length;
    await onUpdateGoal(goal.goalId, {
      milestones: next,
      progressPercent: Math.round((done / next.length) * 100),
    });
    setMilestoneDrafts((p) => ({ ...p, [goal.goalId]: '' }));
  };

  const toggleMilestone = async (goal: PersonalGoal, id: string) => {
    const next = goal.milestones.map((m) => (m.id === id ? { ...m, done: !m.done } : m));
    const done = next.filter((m) => m.done).length;
    await onUpdateGoal(goal.goalId, {
      milestones: next,
      progressPercent: next.length > 0 ? Math.round((done / next.length) * 100) : goal.progressPercent,
    });
  };

  const visibleGoals =
    filterHorizon === 'all' ? goals : goals.filter((g) => g.horizon === filterHorizon);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Personal Goals
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track daily objectives, weekly targets, monthly sprints, and yearly milestones.
          </p>
        </div>

        <select
          aria-label="Filter goals by horizon"
          value={filterHorizon}
          onChange={(e) => setFilterHorizon(e.target.value as GoalHorizon | 'all')}
          className="px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 self-start sm:self-auto"
        >
          <option value="all">All horizons</option>
          {HORIZONS.map((h) => (
            <option key={h.id} value={h.id}>{h.label}</option>
          ))}
        </select>
      </div>

      {/* Add goal bar */}
      <form
        onSubmit={handleCreate}
        className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 md:grid-cols-12 gap-2.5"
      >
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New goal (e.g., Complete Physics Chapters 1–5)"
          className="md:col-span-5 px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
        />
        <select
          value={horizon}
          onChange={(e) => setHorizon(e.target.value as GoalHorizon)}
          className="md:col-span-2 px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
        >
          {HORIZONS.map((h) => (
            <option key={h.id} value={h.id}>{h.label}</option>
          ))}
        </select>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskPriority)}
          className="md:col-span-1 px-2 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
        >
          <option value="High">High</option>
          <option value="Medium">Med</option>
          <option value="Low">Low</option>
        </select>
        <input
          type="date"
          aria-label="Goal target date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          className="md:col-span-2 px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
        />
        <button
          type="submit"
          disabled={creating || !title.trim()}
          className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-4 h-4" /> Add goal
        </button>
      </form>

      {visibleGoals.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-dashed border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-500">
          No goals yet. Add your first monthly or yearly goal above.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleGoals.map((goal) => {
            const linkedCount = allTasks.filter((t) => !t.isDeleted && t.goalId === goal.goalId).length;
            const done = goal.status === 'completed';

            return (
              <div
                key={goal.goalId}
                className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <Target className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span className="capitalize">{goal.horizon.replace('_', ' ')}</span>
                      <span>·</span>
                      <span>{goal.priority}</span>
                      {goal.targetDate && (
                        <>
                          <span>·</span>
                          <span className="tabular-nums">Due {goal.targetDate}</span>
                        </>
                      )}
                    </div>
                    <h2 className={`font-display text-base font-semibold mt-1 ${done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                      {goal.title}
                    </h2>
                    {linkedCount > 0 && (
                      <p className="text-[11px] text-slate-400 mt-0.5">{linkedCount} linked task{linkedCount === 1 ? '' : 's'}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateGoal(goal.goalId, {
                          status: done ? 'active' : 'completed',
                          progressPercent: done ? goal.progressPercent : 100,
                        })
                      }
                      title={done ? 'Reopen goal' : 'Mark goal completed'}
                      className={`p-1.5 rounded-lg cursor-pointer ${done ? 'text-emerald-600' : 'text-slate-400 hover:text-emerald-600'}`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal)}
                      aria-label={`Delete goal ${goal.title}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-500">Progress</span>
                    <span className="font-semibold text-[#2563EB] dark:text-[#60A5FA]">{goal.progressPercent}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${done ? 'bg-emerald-500' : 'bg-[#2563EB]'}`}
                      style={{ width: `${goal.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Milestones */}
                <div className="space-y-1.5">
                  {goal.milestones.map((m) => (
                    <label
                      key={m.id}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={m.done}
                        onChange={() => toggleMilestone(goal, m.id)}
                        className="accent-[#2563EB] w-3.5 h-3.5"
                      />
                      <span className={m.done ? 'line-through text-slate-400' : ''}>{m.title}</span>
                    </label>
                  ))}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={milestoneDrafts[goal.goalId] || ''}
                      onChange={(e) =>
                        setMilestoneDrafts((p) => ({ ...p, [goal.goalId]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void addMilestone(goal);
                        }
                      }}
                      placeholder="Add milestone..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => void addMilestone(goal)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
