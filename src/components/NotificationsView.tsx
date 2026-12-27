import { useState } from 'react';
import { Bell, Check, Clock, Trash2 } from 'lucide-react';
import type { NotificationEntry, ReminderSettings } from '../types/workspace';

interface NotificationsViewProps {
  settings: ReminderSettings;
  entries: NotificationEntry[];
  onSaveSettings: (next: ReminderSettings) => Promise<void>;
  onMarkRead: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onSnooze: (entry: NotificationEntry, minutes: number) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const TIMEZONES = [
  'Asia/Kolkata',
  'Asia/Dubai',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
  'UTC',
];

export function NotificationsView({
  settings,
  entries,
  onSaveSettings,
  onMarkRead,
  onDelete,
  onSnooze,
  onNotify,
}: NotificationsViewProps) {
  const [draft, setDraft] = useState<ReminderSettings>(settings);
  const [saving, setSaving] = useState(false);
  const permission =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  const requestPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onNotify('info', 'Browser notifications are not supported on this device.');
      return;
    }
    const result = await Notification.requestPermission();
    onNotify(
      result === 'granted' ? 'success' : 'info',
      result === 'granted'
        ? 'Browser notifications enabled.'
        : `Notification permission is ${result}.`
    );
  };

  const sendTestNotification = () => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('Cadence — Test Reminder', {
        body: `Reminders active for timezone ${draft.timezone}. Quiet hours respected.`,
        icon: '/pwa-192x192.png',
      });
      onNotify('success', 'Test notification sent.');
    } else {
      onNotify('info', 'Enable browser notification permission first.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings(draft);
      onNotify('success', 'Reminder settings saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Notifications &amp; Reminders
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Respects your timezone (default Asia/Kolkata), quiet hours, and never reminds you about completed tasks.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={requestPermission}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5" />
            {permission === 'granted' ? 'Permission granted' : 'Enable browser alerts'}
          </button>
          <button
            type="button"
            onClick={sendTestNotification}
            className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
          >
            Test alert
          </button>
        </div>
      </div>

      {/* Settings form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Reminders enabled</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Active while the app is open in a browser tab or installed PWA.</p>
          </div>
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
            className="w-4 h-4 accent-[#2563EB]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label htmlFor="nt-tz" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Timezone</label>
            <select
              id="nt-tz"
              value={draft.timezone}
              onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>{tz}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="nt-morning" className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
              <span>Morning reminder</span>
              <input
                type="checkbox"
                checked={draft.morningEnabled}
                onChange={(e) => setDraft({ ...draft, morningEnabled: e.target.checked })}
                className="accent-[#2563EB]"
              />
            </label>
            <input
              id="nt-morning"
              type="time"
              value={draft.morningTime}
              onChange={(e) => setDraft({ ...draft, morningTime: e.target.value })}
              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="nt-evening" className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-1">
              <span>Evening summary</span>
              <input
                type="checkbox"
                checked={draft.eveningEnabled}
                onChange={(e) => setDraft({ ...draft, eveningEnabled: e.target.checked })}
                className="accent-[#2563EB]"
              />
            </label>
            <input
              id="nt-evening"
              type="time"
              value={draft.eveningTime}
              onChange={(e) => setDraft({ ...draft, eveningTime: e.target.value })}
              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label htmlFor="nt-journal" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Daily journal reminder time
            </label>
            <input
              id="nt-journal"
              type="time"
              value={draft.journalReminderTime || '21:00'}
              onChange={(e) => setDraft({ ...draft, journalReminderTime: e.target.value })}
              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="nt-cap" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
              Daily workload capacity (minutes)
            </label>
            <input
              id="nt-cap"
              type="number"
              min={60}
              max={960}
              step={30}
              value={draft.dailyCapacityMinutes || 480}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  dailyCapacityMinutes: Math.max(60, Math.min(960, Number(e.target.value) || 480)),
                })
              }
              className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={draft.quietHoursEnabled}
              onChange={(e) => setDraft({ ...draft, quietHoursEnabled: e.target.checked })}
              className="accent-[#2563EB]"
            />
            Quiet hours (mute alerts during sleep/focus window)
          </label>
          <div className="flex items-center gap-3">
            <input
              type="time"
              aria-label="Quiet hours start"
              value={draft.quietStart}
              onChange={(e) => setDraft({ ...draft, quietStart: e.target.value })}
              className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="time"
              aria-label="Quiet hours end"
              value={draft.quietEnd}
              onChange={(e) => setDraft({ ...draft, quietEnd: e.target.value })}
              className="px-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 tabular-nums"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save reminder settings'}
          </button>
        </div>
      </form>

      {/* Honest note about closed-browser Web Push */}
      <div className="px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        <strong>About background push when the tab is closed:</strong> In-app and desktop notifications work right now while Cadence is open or installed as a PWA. True closed-browser push delivery requires generating VAPID keys (or configuring Firebase Cloud Messaging Web Push) and deploying a scheduled backend worker.
      </div>

      {/* Inbox */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Reminder log ({entries.length})
          </h2>
        </div>
        {entries.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Fired reminders and snoozed alerts will appear here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {entries.map((entry) => (
              <div key={entry.notificationId} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-sm font-medium ${entry.isRead ? 'text-slate-500' : 'text-slate-900 dark:text-slate-100'}`}>
                    {entry.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{entry.body}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSnooze(entry, 15)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <Clock className="w-3 h-3" /> 15m
                  </button>
                  {!entry.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(entry.notificationId)}
                      aria-label="Mark notification read"
                      className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(entry.notificationId)}
                    aria-label="Delete notification"
                    className="p-1.5 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
