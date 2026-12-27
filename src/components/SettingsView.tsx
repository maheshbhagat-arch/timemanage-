import { useEffect, useState } from 'react';
import { Download, LogOut, Moon, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type {
  DateFormatOption,
  TaskItem,
  ThemeMode,
  TimeFormatOption,
} from '../types';
import { BLUEPRINT_LIMITS, validateProfileName } from '../utils/taskLogic';

interface SettingsViewProps {
  tasks: TaskItem[];
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onRequestLogout: () => void;
}

const DATE_FORMATS: Array<{ value: DateFormatOption; sample: string }> = [
  { value: 'MMM d, yyyy', sample: 'Dec 27, 2026' },
  { value: 'MM/DD/YYYY', sample: '12/27/2026' },
  { value: 'DD/MM/YYYY', sample: '27/12/2026' },
  { value: 'YYYY-MM-DD', sample: '2026-12-27' },
];

export function SettingsView({ tasks, onNotify, onRequestLogout }: SettingsViewProps) {
  const { profile, saveProfileName, savePreferences } = useAuth();
  const [name, setName] = useState(profile?.name || '');
  const [theme, setTheme] = useState<ThemeMode>(profile?.preferences.theme || 'light');
  const [dateFormat, setDateFormat] = useState<DateFormatOption>(
    profile?.preferences.dateFormat || 'MMM d, yyyy'
  );
  const [timeFormat, setTimeFormat] = useState<TimeFormatOption>(
    profile?.preferences.timeFormat || '12h'
  );
  const [savingName, setSavingName] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [nameError, setNameError] = useState('');

  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setTheme(profile.preferences.theme);
      setDateFormat(profile.preferences.dateFormat);
      setTimeFormat(profile.preferences.timeFormat);
    }
  }, [profile]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateProfileName(name);
    if (err) {
      setNameError(err);
      return;
    }
    setNameError('');
    setSavingName(true);
    try {
      await saveProfileName(name);
      onNotify('success', 'Display name updated.');
    } catch (error) {
      onNotify('error', error instanceof Error ? error.message : 'Unable to update name.');
    } finally {
      setSavingName(false);
    }
  };

  const applyPreferences = async (next: {
    theme: ThemeMode;
    dateFormat: DateFormatOption;
    timeFormat: TimeFormatOption;
  }) => {
    setTheme(next.theme);
    setDateFormat(next.dateFormat);
    setTimeFormat(next.timeFormat);
    setSavingPrefs(true);
    try {
      await savePreferences(next);
      onNotify('success', 'Preferences saved.');
    } catch (error) {
      onNotify('error', error instanceof Error ? error.message : 'Unable to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: profile?.email || '',
      totalTasks: tasks.length,
      tasks: tasks.map((t) => ({
        title: t.title,
        description: t.description,
        date: t.date,
        time: t.time,
        priority: t.priority,
        category: t.category,
        isCompleted: t.isCompleted,
        isDeleted: t.isDeleted,
        createdAt: t.createdAt?.toISOString() ?? null,
        completedAt: t.completedAt?.toISOString() ?? null,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadence-tasks-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify('success', 'Task archive downloaded as JSON.');
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage your profile, appearance, and preferred date &amp; time formats.
        </p>
      </div>

      {/* Display name */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
          Profile details
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          This name appears in your greeting and account menu.
        </p>
        <form onSubmit={handleSaveName} className="space-y-3">
          <div>
            <label
              htmlFor="settings-display-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Display name
            </label>
            <input
              id="settings-display-name"
              type="text"
              maxLength={BLUEPRINT_LIMITS.NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
            />
            {nameError && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{nameError}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Account email
            </label>
            <p className="text-sm text-slate-600 dark:text-slate-400">{profile?.email}</p>
          </div>
          <div className="pt-1">
            <button
              type="submit"
              disabled={savingName}
              className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-60"
            >
              {savingName ? 'Saving...' : 'Save name'}
            </button>
          </div>
        </form>
      </section>

      {/* Appearance & Formatting */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Appearance &amp; formatting
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Preferences sync to your account across devices.
          </p>
        </div>

        {/* Theme */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Theme</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose between light and dark surfaces.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
            <button
              type="button"
              disabled={savingPrefs}
              onClick={() => applyPreferences({ theme: 'light', dateFormat, timeFormat })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              type="button"
              disabled={savingPrefs}
              onClick={() => applyPreferences({ theme: 'dark', dateFormat, timeFormat })}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#111827] text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800" />

        {/* Date format */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <label
              htmlFor="settings-date-format"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Date format
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Used in lists, history, and timestamps.
            </p>
          </div>
          <select
            id="settings-date-format"
            disabled={savingPrefs}
            value={dateFormat}
            onChange={(e) =>
              applyPreferences({
                theme,
                dateFormat: e.target.value as DateFormatOption,
                timeFormat,
              })
            }
            className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 tabular-nums focus:border-[#2563EB] focus:outline-none"
          >
            {DATE_FORMATS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.sample} ({f.value})
              </option>
            ))}
          </select>
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800" />

        {/* Time format */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Time format</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between 12-hour and 24-hour clock.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
            {(['12h', '24h'] as TimeFormatOption[]).map((tf) => (
              <button
                key={tf}
                type="button"
                disabled={savingPrefs}
                onClick={() => applyPreferences({ theme, dateFormat, timeFormat: tf })}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  timeFormat === tf
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tf === '12h' ? '12-hour (2:30 PM)' : '24-hour (14:30)'}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Data & Account */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Data &amp; session
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Download a local backup copy of your tasks or sign out of this device.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={onRequestLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/35 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </section>
    </div>
  );
}
