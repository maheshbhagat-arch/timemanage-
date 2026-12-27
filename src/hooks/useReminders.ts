import { useEffect, useRef } from 'react';
import type {
  ReminderSettings,
  TaskOccurrence,
  TaskTemplate,
} from '../types/workspace';
import {
  buildDailySheetRows,
  getDateInTimezone,
  getTimeHHmmInTimezone,
  isWithinQuietHours,
} from '../utils/recurrenceEngine';

interface UseRemindersParams {
  uid: string | null;
  settings: ReminderSettings;
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  onLogReminder: (entry: {
    taskId?: string;
    listId?: string;
    title: string;
    body: string;
    type: 'morning' | 'task' | 'evening' | 'snooze';
    scheduledDate: string;
  }) => void;
}

/**
 * In-app Browser Notification scheduler honoring timezone (default Asia/Kolkata),
 * quiet hours, and never notifying already-completed tasks.
 */
export function useReminders({
  uid,
  settings,
  allTasks,
  allOccurrences,
  onLogReminder,
}: UseRemindersParams) {
  const firedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!uid || !settings.enabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;

    const tick = () => {
      const now = new Date();
      const todayStr = getDateInTimezone(now, settings.timezone);
      const nowHHmm = getTimeHHmmInTimezone(now, settings.timezone);

      if (
        settings.quietHoursEnabled &&
        isWithinQuietHours(nowHHmm, settings.quietStart, settings.quietEnd)
      ) {
        return;
      }

      const todayRows = buildDailySheetRows(allTasks, allOccurrences, todayStr, todayStr);
      const pendingRows = todayRows.filter((r) => r.status === 'pending');

      const emit = (
        key: string,
        title: string,
        body: string,
        type: 'morning' | 'task' | 'evening',
        taskId?: string,
        listId?: string
      ) => {
        if (firedRef.current.has(key)) return;
        firedRef.current.add(key);

        if (Notification.permission === 'granted') {
          try {
            new Notification(title, {
              body,
              icon: '/pwa-192x192.png',
              tag: key,
            });
          } catch {
            // Browser may block notifications in certain iframe contexts
          }
        }

        onLogReminder({
          taskId,
          listId,
          title,
          body,
          type,
          scheduledDate: todayStr,
        });
      };

      // Morning reminder
      if (settings.morningEnabled && nowHHmm === settings.morningTime && pendingRows.length > 0) {
        const first = pendingRows[0].task.title;
        emit(
          `morning_${todayStr}`,
          'Good Morning!',
          `You have ${pendingRows.length} tasks planned today. Your first task: ${first}.`,
          'morning'
        );
      }

      // Evening reminder
      if (settings.eveningEnabled && nowHHmm === settings.eveningTime && pendingRows.length > 0) {
        emit(
          `evening_${todayStr}`,
          'Evening progress check',
          `${pendingRows.length} task${pendingRows.length === 1 ? '' : 's'} still pending today. Wrap up or review tomorrow.`,
          'evening'
        );
      }

      // Individual task reminders (never for completed/skipped tasks!)
      for (const row of pendingRows) {
        if (!row.task.notificationEnabled || !row.task.reminderTime) continue;
        if (row.task.reminderTime === nowHHmm) {
          emit(
            `task_${row.task.taskId}_${todayStr}_${row.task.reminderTime}`,
            `Reminder: ${row.task.title}`,
            row.task.description || `Scheduled at ${row.task.reminderTime} (${settings.timezone}).`,
            'task',
            row.task.taskId,
            row.task.listId
          );
        }
      }
    };

    const interval = window.setInterval(tick, 30000);
    return () => window.clearInterval(interval);
  }, [uid, settings, allTasks, allOccurrences, onLogReminder]);
}
