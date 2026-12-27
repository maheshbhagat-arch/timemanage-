import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Download,
  LogOut,
  MessageSquareText,
  Moon,
  Sun,
  Upload,
} from 'lucide-react';
import type {
  DateFormatOption,
  ThemeMode,
  TimeFormatOption,
  UserPreferences,
  UserProfile,
} from '../types';
import type {
  TaskList,
  TaskOccurrence,
  TaskTemplate,
  WorkspaceView,
} from '../types/workspace';
import { exportFullBackupJson } from '../utils/exporters';
import { validateProfileName } from '../utils/taskLogic';

export interface ParsedBackupPayload {
  lists?: Array<Partial<TaskList>>;
  tasks?: Array<Partial<TaskTemplate>>;
  occurrences?: Array<Partial<TaskOccurrence>>;
}

interface WorkspaceSettingsViewProps {
  profile: UserProfile | null;
  lists: TaskList[];
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  onSaveProfileName: (name: string) => Promise<void>;
  onSavePreferences: (prefs: UserPreferences) => Promise<void>;
  onRequestRestoreBackup: (payload: ParsedBackupPayload, summary: string) => void;
  onNavigate: (view: WorkspaceView) => void;
  onRequestLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function WorkspaceSettingsView({
  profile,
  lists,
  allTasks,
  allOccurrences,
  onSaveProfileName,
  onSavePreferences,
  onRequestRestoreBackup,
  onNavigate,
  onRequestLogout,
  onNotify,
}: WorkspaceSettingsViewProps) {
  const [name, setName] = useState(profile?.name || '');
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (profile?.name) setName(profile.name);
  }, [profile?.name]);

  const prefs: UserPreferences = profile?.preferences ?? {
    theme: 'light',
    dateFormat: 'MMM d, yyyy',
    timeFormat: '12h',
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateProfileName(name);
    if (err) {
      setNameError(err);
      return;
    }
    setSavingName(true);
    setNameError('');
    try {
      await onSaveProfileName(name);
      onNotify('success', 'Display name updated.');
    } catch (error) {
      setNameError(error instanceof Error ? error.message : 'Unable to save display name.');
    } finally {
      setSavingName(false);
    }
  };

  const updatePref = async (patch: Partial<UserPreferences>) => {
    try {
      await onSavePreferences({ ...prefs, ...patch });
      onNotify('success', 'Preferences saved.');
    } catch (error) {
      onNotify('error', error instanceof Error ? error.message : 'Unable to save preference.');
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as ParsedBackupPayload;
      const listCount = Array.isArray(parsed.lists) ? parsed.lists.length : 0;
      const taskCount = Array.isArray(parsed.tasks) ? parsed.tasks.length : 0;
      const occCount = Array.isArray(parsed.occurrences) ? parsed.occurrences.length : 0;
      if (listCount === 0 && taskCount === 0 && occCount === 0) {
        onNotify('error', 'This JSON file does not contain any valid Cadence backup records.');
        return;
      }
      onRequestRestoreBackup(
        parsed,
        `Restore ${listCount} list${listCount === 1 ? '' : 's'}, ${taskCount} task${taskCount === 1 ? '' : 's'}, and ${occCount} occurrence record${occCount === 1 ? '' : 's'} into your Firestore account? Matching IDs will be overwritten safely.`
      );
    } catch {
      onNotify('error', 'Invalid JSON backup file.');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Personal appearance, date &amp; time formats, full JSON backup, and account preferences.
        </p>
      </div>

      {/* Display Name */}
      <form
        onSubmit={handleSaveName}
        className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-3"
      >
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Personal name
        </h2>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            aria-label="Display name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            className="flex-1 px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={savingName}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {savingName ? 'Saving...' : 'Save name'}
          </button>
        </div>
        {nameError && <p className="text-xs text-red-600 dark:text-red-400">{nameError}</p>}
      </form>

      {/* Theme & Formats */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Appearance
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between light and dark themes.
            </p>
          </div>
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
            {(
              [
                { id: 'light' as ThemeMode, label: 'Light', icon: Sun },
                { id: 'dark' as ThemeMode, label: 'Dark', icon: Moon },
              ]
            ).map((opt) => {
              const Icon = opt.icon;
              const active = prefs.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePref({ theme: opt.id })}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label htmlFor="st-datefmt" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Date format
            </label>
            <select
              id="st-datefmt"
              value={prefs.dateFormat}
              onChange={(e) => updatePref({ dateFormat: e.target.value as DateFormatOption })}
              className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              <option value="MMM d, yyyy">Dec 27, 2026</option>
              <option value="DD/MM/YYYY">27/12/2026</option>
              <option value="MM/DD/YYYY">12/27/2026</option>
              <option value="YYYY-MM-DD">2026-12-27</option>
            </select>
          </div>
          <div>
            <label htmlFor="st-timefmt" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Time format
            </label>
            <select
              id="st-timefmt"
              value={prefs.timeFormat}
              onChange={(e) => updatePref({ timeFormat: e.target.value as TimeFormatOption })}
              className="w-full px-3 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              <option value="12h">12-hour (7:30 AM)</option>
              <option value="24h">24-hour (07:30)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Shortcuts to AI & Notification Settings */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('ai')}
          className="text-left rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 hover:border-[#2563EB] transition-colors cursor-pointer"
        >
          <MessageSquareText className="w-5 h-5 text-[#2563EB] mb-2" />
          <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            AI Coach &amp; NVIDIA Status
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Nemotron 3 Ultra connection test &amp; coaching style
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('notifications')}
          className="text-left rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 hover:border-[#2563EB] transition-colors cursor-pointer"
        >
          <Bell className="w-5 h-5 text-[#2563EB] mb-2" />
          <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Reminders &amp; Quiet Hours
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Timezone, morning/evening alerts &amp; browser permission
          </p>
        </button>
      </section>

      {/* Full JSON Backup & Restore */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Backup &amp; Restore
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {lists.length} list{lists.length === 1 ? '' : 's'} · {allTasks.length} task template{allTasks.length === 1 ? '' : 's'} · {allOccurrences.length} daily occurrence{allOccurrences.length === 1 ? '' : 's'} currently synced in Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              exportFullBackupJson(profile?.email || '', lists, allTasks, allOccurrences);
              onNotify('success', 'Full JSON backup downloaded.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download full backup (JSON)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            Restore from JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileSelected}
            className="hidden"
          />
        </div>
      </section>

      {/* Sign out */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Session
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Signed in as {profile?.email || 'owner'}
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/35 hover:bg-red-100 dark:hover:bg-red-950/60 cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </section>
    </div>
  );
}
