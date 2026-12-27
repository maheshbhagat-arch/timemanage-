import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  Pause,
  Play,
  RotateCcw,
  Save,
  Timer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DailySheetRow,
  FocusSession,
  OccurrenceStatus,
} from '../types/workspace';
import { addDaysToDateString } from '../utils/taskLogic';

interface FocusModeViewProps {
  todayStr: string;
  todayRows: DailySheetRow[];
  initialTaskId?: string | null;
  sessions: FocusSession[];
  onSaveSession: (session: Omit<FocusSession, 'sessionId' | 'userId'>) => Promise<void>;
  onSetStatus: (row: DailySheetRow, status: OccurrenceStatus) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function FocusModeView({
  todayStr,
  todayRows,
  initialTaskId,
  sessions,
  onSaveSession,
  onSetStatus,
  onNotify,
}: FocusModeViewProps) {
  const [selectedTaskId, setSelectedTaskId] = useState<string>(initialTaskId || '');
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const startedAtRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialTaskId) setSelectedTaskId(initialTaskId);
  }, [initialTaskId]);

  const selectedRow = useMemo(
    () => todayRows.find((r) => r.task.taskId === selectedTaskId) ?? null,
    [todayRows, selectedTaskId]
  );

  const plannedTotalSeconds = (mode === 'focus' ? focusMinutes : breakMinutes) * 60;

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          void handleAutoCompleteSession();
          return 0;
        }
        return prev - 1;
      });
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const handleAutoCompleteSession = async () => {
    const mins = Math.max(1, Math.round((plannedTotalSeconds || 60) / 60));
    const endedAt = new Date().toISOString();
    await onSaveSession({
      taskId: selectedRow?.task.taskId,
      listId: selectedRow?.task.listId,
      taskTitle: selectedRow?.task.title || (mode === 'break' ? 'Break' : 'Free Focus'),
      localDate: todayStr,
      mode,
      plannedMinutes: mode === 'focus' ? focusMinutes : breakMinutes,
      actualMinutes: mins,
      completed: true,
      startedAt: startedAtRef.current || endedAt,
      endedAt,
    });
    startedAtRef.current = null;
    setElapsedSeconds(0);
    onNotify('success', mode === 'focus' ? 'Focus session complete & saved!' : 'Break finished! Ready to focus.');
  };

  const switchMode = (nextMode: 'focus' | 'break') => {
    setRunning(false);
    setMode(nextMode);
    setElapsedSeconds(0);
    startedAtRef.current = null;
    setSecondsLeft((nextMode === 'focus' ? focusMinutes : breakMinutes) * 60);
  };

  const applyDuration = (nextMode: 'focus' | 'break', mins: number) => {
    const safe = Math.max(1, Math.min(180, mins));
    if (nextMode === 'focus') setFocusMinutes(safe);
    else setBreakMinutes(safe);
    if (mode === nextMode && !running) {
      setSecondsLeft(safe * 60);
      setElapsedSeconds(0);
    }
  };

  const handleToggleRun = () => {
    if (!running) {
      if (secondsLeft === 0) setSecondsLeft(plannedTotalSeconds);
      if (!startedAtRef.current) startedAtRef.current = new Date().toISOString();
      setRunning(true);
    } else {
      setRunning(false);
    }
  };

  const handleReset = () => {
    setRunning(false);
    setSecondsLeft(plannedTotalSeconds);
    setElapsedSeconds(0);
    startedAtRef.current = null;
  };

  const handleSavePartial = async () => {
    if (elapsedSeconds < 30) {
      onNotify('info', 'Run timer for at least 30 seconds to log a session.');
      return;
    }
    const mins = Math.max(1, Math.round(elapsedSeconds / 60));
    const endedAt = new Date().toISOString();
    setRunning(false);
    await onSaveSession({
      taskId: selectedRow?.task.taskId,
      listId: selectedRow?.task.listId,
      taskTitle: selectedRow?.task.title || (mode === 'break' ? 'Break' : 'Free Focus'),
      localDate: todayStr,
      mode,
      plannedMinutes: mode === 'focus' ? focusMinutes : breakMinutes,
      actualMinutes: mins,
      completed: false,
      startedAt: startedAtRef.current || endedAt,
      endedAt,
    });
    startedAtRef.current = null;
    setElapsedSeconds(0);
    setSecondsLeft(plannedTotalSeconds);
    onNotify('success', `Saved ${mins} min ${mode} session.`);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const progress = plannedTotalSeconds > 0 ? 1 - secondsLeft / plannedTotalSeconds : 0;
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(1, progress)));

  const todayFocusMinutes = useMemo(
    () =>
      sessions
        .filter((s) => s.localDate === todayStr && s.mode === 'focus')
        .reduce((acc, s) => acc + s.actualMinutes, 0),
    [sessions, todayStr]
  );

  const weeklyChartData = useMemo(() => {
    const out: Array<{ label: string; minutes: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDaysToDateString(todayStr, -i);
      const mins = sessions
        .filter((s) => s.localDate === d && s.mode === 'focus')
        .reduce((acc, s) => acc + s.actualMinutes, 0);
      out.push({ label: d.slice(5), minutes: mins });
    }
    return out;
  }, [sessions, todayStr]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Focus Mode
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Optional Pomodoro &amp; break timer — you can always tick tasks done directly from the sheet.
          </p>
        </div>

        <div className="text-sm font-medium text-slate-600 dark:text-slate-300 tabular-nums">
          Today focused: <strong className="text-[#2563EB] dark:text-[#60A5FA]">{todayFocusMinutes} min</strong>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Timer Card */}
        <section className="xl:col-span-7 rounded-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col items-center gap-6">
          {/* Focus / Break Switch */}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => switchMode('focus')}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'focus'
                  ? 'bg-white dark:bg-[#111827] text-[#2563EB] shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Timer className="w-3.5 h-3.5" /> Focus
            </button>
            <button
              type="button"
              onClick={() => switchMode('break')}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                mode === 'break'
                  ? 'bg-white dark:bg-[#111827] text-emerald-600 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Coffee className="w-3.5 h-3.5" /> Break
            </button>
          </div>

          {/* Task Linkage Dropdown */}
          <div className="w-full max-w-md space-y-2">
            <label htmlFor="focus-task" className="block text-xs font-medium text-slate-500 dark:text-slate-400 text-center">
              Link to task (optional)
            </label>
            <select
              id="focus-task"
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            >
              <option value="">Free focus session (no task linked)</option>
              {todayRows.map((row) => (
                <option key={row.task.taskId} value={row.task.taskId}>
                  {row.status === 'completed' ? '✓ ' : ''}
                  {row.task.title}
                  {row.task.reminderTime ? ` (${row.task.reminderTime})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Circular Progress Ring */}
          <div className="relative w-[240px] h-[240px] flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 240 240">
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="12"
                className="text-slate-100 dark:text-slate-800"
              />
              <circle
                cx="120"
                cy="120"
                r={radius}
                fill="none"
                stroke={mode === 'focus' ? '#2563EB' : '#059669'}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-5xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
                {mm}:{ss}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 mt-1 capitalize">
                {running ? `${mode} running` : `${mode} paused`}
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleRun}
              className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer ${
                mode === 'focus'
                  ? 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{running ? 'Pause' : elapsedSeconds > 0 ? 'Resume' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset timer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Reset
            </button>
            <button
              type="button"
              onClick={handleSavePartial}
              disabled={elapsedSeconds < 30}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-45"
            >
              <Save className="w-4 h-4" /> Log session
            </button>
          </div>

          {/* Optional Direct Tick Complete */}
          {selectedRow && (
            <button
              type="button"
              onClick={() =>
                onSetStatus(selectedRow, selectedRow.status === 'completed' ? 'pending' : 'completed')
              }
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                selectedRow.status === 'completed'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#2563EB]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {selectedRow.status === 'completed'
                ? `"${selectedRow.task.title}" completed ✓`
                : `Mark "${selectedRow.task.title}" done directly`}
            </button>
          )}

          {/* Presets */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 w-full text-xs">
            <span className="text-slate-500">Focus:</span>
            {[15, 25, 45, 60].map((m) => (
              <button
                key={`f-${m}`}
                type="button"
                onClick={() => applyDuration('focus', m)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                  focusMinutes === m
                    ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 text-[#1D4ED8] dark:text-[#93C5FD] font-semibold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {m}m
              </button>
            ))}
            <span className="text-slate-300 dark:text-slate-700 mx-1">|</span>
            <span className="text-slate-500">Break:</span>
            {[5, 10, 15].map((m) => (
              <button
                key={`b-${m}`}
                type="button"
                onClick={() => applyDuration('break', m)}
                className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                  breakMinutes === m
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>
        </section>

        {/* Right column: Weekly Focus Chart + History */}
        <div className="xl:col-span-5 space-y-5">
          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Last 7 days focus minutes
            </h2>
            <div className="h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyChartData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="minutes" name="Minutes" fill="#2563EB" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Recent sessions ({sessions.length})
              </h2>
            </div>
            {sessions.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Completed or logged focus sessions will appear here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[300px] overflow-y-auto">
                {sessions.slice(0, 20).map((s) => (
                  <div key={s.sessionId} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {s.taskTitle}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 capitalize">
                        {s.localDate} · {s.mode} {s.completed ? '· finished' : '· partial'}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-[#2563EB] dark:text-[#60A5FA] whitespace-nowrap">
                      {s.actualMinutes}m
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
