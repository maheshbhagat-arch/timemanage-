import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Moon, Plus, Sun, WifiOff } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { AuthView } from './components/AuthView';
import { WorkspaceSidebar } from './components/WorkspaceSidebar';
import { HomeDashboardView } from './components/HomeDashboardView';
import { SpreadsheetTaskSheet } from './components/SpreadsheetTaskSheet';
import { WeeklyPlannerView } from './components/WeeklyPlannerView';
import { WorkspaceCalendarView } from './components/WorkspaceCalendarView';
import { FocusModeView } from './components/FocusModeView';
import { AllListsView } from './components/AllListsView';
import { InboxView, VaultView } from './components/InboxVaultViews';
import { GoalsView } from './components/GoalsView';
import { DailyJournalView } from './components/DailyJournalView';
import { JourneyView } from './components/JourneyView';
import { WorkspaceHistoryView } from './components/WorkspaceHistoryView';
import { AnalyticsView } from './components/AnalyticsView';
import { AiMotivationView } from './components/AiMotivationView';
import { NotificationsView } from './components/NotificationsView';
import {
  WorkspaceSettingsView,
  type ParsedBackupPayload,
} from './components/WorkspaceSettingsView';
import { WorkspaceProfileView } from './components/WorkspaceProfileView';
import { MorningMotivationModal } from './components/MorningMotivationModal';
import { TaskSettingsDrawer } from './components/TaskSettingsDrawer';
import { ListSettingsModal } from './components/ListSettingsModal';
import { ConfirmModal } from './components/ConfirmModal';
import { ToastContainer } from './components/ToastContainer';
import { useReminders } from './hooks/useReminders';
import {
  copyTasksToDate,
  createTaskList,
  createTaskTemplate,
  deleteNotificationEntry,
  deleteTaskListRecord,
  duplicateTaskList,
  ensureStarterList,
  loadAiDailyCache,
  loadAiPreferences,
  loadReminderSettings,
  logNotificationEntry,
  markNotificationRead,
  permanentlyDeleteTaskTemplate,
  reorderTaskTemplates,
  restoreBackupToFirestore,
  saveSettingsDoc,
  setOccurrenceStatus,
  subscribeToListOccurrences,
  subscribeToLists,
  subscribeToListTasks,
  subscribeToNotifications,
  updateTaskList,
  updateTaskTemplate,
  type CreateTaskTemplateInput,
} from './services/workspaceService';
import {
  createGoal,
  createVaultNote,
  deleteGoal,
  deleteVaultNote,
  logAgentAction,
  recordFocusSession,
  saveJournalEntry,
  subscribeToAgentActions,
  subscribeToFocusSessions,
  subscribeToGoals,
  subscribeToJournalEntries,
  subscribeToNotes,
  updateGoal,
} from './services/lifeOsService';
import { askNemotron, fetchAiStatus } from './services/aiService';
import { getFirebaseErrorMessage } from './lib/firebase';
import type { ToastMessage } from './types';
import {
  DEFAULT_AI_PREFERENCES,
  DEFAULT_REMINDER_SETTINGS,
  type AgentActionLog,
  type AiDailyCache,
  type AiPreferences,
  type DailySheetRow,
  type FocusSession,
  type JournalEntry,
  type ListDisplaySettings,
  type NotificationEntry,
  type OccurrenceStatus,
  type PendingReason,
  type PersonalGoal,
  type ProposedAgentAction,
  type ReminderSettings,
  type TaskList,
  type TaskOccurrence,
  type TaskPriority,
  type TaskTemplate,
  type VaultNote,
  type WorkspaceView,
} from './types/workspace';
import {
  buildAiContextSnapshot,
  buildDailySheetRows,
  computeDayStats,
  getDateInTimezone,
} from './utils/recurrenceEngine';
import { addDaysToDateString } from './utils/taskLogic';

interface ConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface UndoAction {
  label: string;
  undo: () => Promise<void>;
}

function WorkspaceShell() {
  const { theme, toggleThemeLocal } = useTheme();
  const {
    user,
    profile,
    authReady,
    logout,
    saveProfileName,
    savePreferences,
    resendVerificationEmail,
    refreshVerificationStatus,
  } = useAuth();

  // Navigation & UI chrome state
  const [activeView, setActiveView] = useState<WorkspaceView>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [fullscreenSheet, setFullscreenSheet] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Settings & AI cache state
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(
    DEFAULT_REMINDER_SETTINGS
  );
  const [aiPrefs, setAiPrefs] = useState<AiPreferences>(DEFAULT_AI_PREFERENCES);
  const [aiDailyCache, setAiDailyCache] = useState<AiDailyCache | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  const todayStr = getDateInTimezone(new Date(), reminderSettings.timezone);
  const tomorrowStr = addDaysToDateString(todayStr, 1);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [activeListId, setActiveListId] = useState<string>('');

  // Firestore data state
  const [lists, setLists] = useState<TaskList[]>([]);
  const [listsLoaded, setListsLoaded] = useState(false);
  const [tasksByList, setTasksByList] = useState<Record<string, TaskTemplate[]>>({});
  const [occurrencesByList, setOccurrencesByList] = useState<Record<string, TaskOccurrence[]>>({});
  const [notifications, setNotifications] = useState<NotificationEntry[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [goals, setGoals] = useState<PersonalGoal[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [vaultNotes, setVaultNotes] = useState<VaultNote[]>([]);
  const [agentActions, setAgentActions] = useState<AgentActionLog[]>([]);

  // Drawers & Modals
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskTemplate | null>(null);
  const [drawerDefaultDate, setDrawerDefaultDate] = useState<string>(todayStr);
  const [editingListSettings, setEditingListSettings] = useState<TaskList | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [showMotivationModal, setShowMotivationModal] = useState(false);
  const greetingTriggeredRef = useRef(false);

  // Toasts & Undo
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const undoStackRef = useRef<UndoAction[]>([]);
  const starterCreatedRef = useRef(false);

  const pushToast = useCallback(
    (
      type: ToastMessage['type'],
      message: string,
      actionLabel?: string,
      onAction?: () => void
    ) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message, actionLabel, onAction }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, actionLabel ? 6500 : 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const registerUndo = useCallback(
    (message: string, undo: () => Promise<void>) => {
      undoStackRef.current = [{ label: message, undo }, ...undoStackRef.current].slice(0, 10);
      pushToast('success', message, 'Undo', () => {
        void undo().then(() => {
          pushToast('info', 'Action undone.');
        });
      });
    },
    [pushToast]
  );

  // Online / offline listener for PWA resilience
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Reset state on sign out
  useEffect(() => {
    if (!user) {
      setLists([]);
      setListsLoaded(false);
      setTasksByList({});
      setOccurrencesByList({});
      setNotifications([]);
      setJournalEntries([]);
      setGoals([]);
      setFocusSessions([]);
      setVaultNotes([]);
      setAgentActions([]);
      setActiveListId('');
      starterCreatedRef.current = false;
      greetingTriggeredRef.current = false;
      setShowMotivationModal(false);
      setAiConfigured(null);
      return;
    }

    const uid = user.uid;
    let active = true;

    // Load user settings & cached daily greeting
    void Promise.all([
      loadReminderSettings(uid),
      loadAiPreferences(uid),
      loadAiDailyCache(uid),
    ])
      .then(([rs, ap, cache]) => {
        if (!active) return;
        setReminderSettings(rs);
        setAiPrefs(ap);
        setAiDailyCache(cache);
        if (!greetingTriggeredRef.current) {
          greetingTriggeredRef.current = true;
          const dateKey = getDateInTimezone(new Date(), rs.timezone);
          let hiddenToday = false;
          try {
            hiddenToday = window.localStorage.getItem(`cadence-hide-greeting-${dateKey}`) === '1';
          } catch {
            // ignore storage errors
          }
          if (ap.greetingPopupEnabled && !hiddenToday) {
            setShowMotivationModal(true);
          }
        }
      })
      .catch(() => {
        // Keep defaults if settings doc doesn't exist yet
      });

    // Check NVIDIA backend configuration silently
    void fetchAiStatus()
      .then((res) => {
        if (active) setAiConfigured(res.configured);
      })
      .catch(() => {
        if (active) setAiConfigured(false);
      });

    const unsubLists = subscribeToLists(
      uid,
      (items) => {
        setLists(items);
        setListsLoaded(true);
        if (items.length === 0 && !starterCreatedRef.current) {
          starterCreatedRef.current = true;
          void ensureStarterList(uid).catch((err) => {
            pushToast('error', getFirebaseErrorMessage(err));
          });
        }
      },
      (err) => {
        setListsLoaded(true);
        pushToast('error', getFirebaseErrorMessage(err));
      }
    );

    const unsubNotifs = subscribeToNotifications(uid, setNotifications);
    const unsubJournal = subscribeToJournalEntries(uid, setJournalEntries);
    const unsubGoals = subscribeToGoals(uid, setGoals);
    const unsubFocus = subscribeToFocusSessions(uid, setFocusSessions);
    const unsubNotes = subscribeToNotes(uid, setVaultNotes);
    const unsubActions = subscribeToAgentActions(uid, setAgentActions);

    return () => {
      active = false;
      unsubLists();
      unsubNotifs();
      unsubJournal();
      unsubGoals();
      unsubFocus();
      unsubNotes();
      unsubActions();
    };
  }, [user, pushToast]);

  // Keep activeListId valid
  useEffect(() => {
    if (lists.length === 0) return;
    if (!activeListId || !lists.some((l) => l.listId === activeListId)) {
      const firstActive = lists.find((l) => !l.isArchived) ?? lists[0];
      setActiveListId(firstActive.listId);
    }
  }, [lists, activeListId]);

  // Subscribe to tasks & occurrences for every list
  const listIdsKey = useMemo(() => lists.map((l) => l.listId).sort().join('|'), [lists]);

  useEffect(() => {
    if (!user || !listIdsKey) return;
    const uid = user.uid;
    const ids = listIdsKey.split('|').filter(Boolean);
    const unsubs: Array<() => void> = [];

    for (const listId of ids) {
      unsubs.push(
        subscribeToListTasks(
          uid,
          listId,
          (items) => {
            setTasksByList((prev) => ({ ...prev, [listId]: items }));
          },
          (err) => pushToast('error', getFirebaseErrorMessage(err))
        )
      );
      unsubs.push(
        subscribeToListOccurrences(
          uid,
          listId,
          (items) => {
            setOccurrencesByList((prev) => ({ ...prev, [listId]: items }));
          },
          (err) => pushToast('error', getFirebaseErrorMessage(err))
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [user, listIdsKey, pushToast]);

  // Flattened arrays across all lists
  const allTasks = useMemo(() => Object.values(tasksByList).flat(), [tasksByList]);
  const allOccurrences = useMemo(() => Object.values(occurrencesByList).flat(), [occurrencesByList]);

  const activeList = useMemo(
    () => lists.find((l) => l.listId === activeListId) ?? lists[0] ?? null,
    [lists, activeListId]
  );

  // Derived sheet rows
  const activeSheetDate =
    activeView === 'today' ? todayStr : activeView === 'tomorrow' ? tomorrowStr : selectedDate;

  const activeTasks = useMemo(
    () => allTasks.filter((t) => !t.isInbox),
    [allTasks]
  );

  const inboxTasks = useMemo(
    () => allTasks.filter((t) => Boolean(t.isInbox) && !t.isDeleted && !t.isArchived),
    [allTasks]
  );

  const todayAllRows = useMemo(
    () => buildDailySheetRows(activeTasks, allOccurrences, todayStr, todayStr),
    [activeTasks, allOccurrences, todayStr]
  );

  const yesterdayAllRows = useMemo(
    () =>
      buildDailySheetRows(
        activeTasks,
        allOccurrences,
        addDaysToDateString(todayStr, -1),
        todayStr
      ),
    [activeTasks, allOccurrences, todayStr]
  );

  const todayAllStats = useMemo(() => computeDayStats(todayAllRows), [todayAllRows]);
  const yesterdayAllStats = useMemo(() => computeDayStats(yesterdayAllRows), [yesterdayAllRows]);

  const activeSheetRows = useMemo(() => {
    if (!activeList) return [];
    const listTasks = (tasksByList[activeList.listId] ?? []).filter((t) => !t.isInbox);
    return buildDailySheetRows(
      listTasks,
      occurrencesByList[activeList.listId] ?? [],
      activeSheetDate,
      todayStr
    );
  }, [activeList, tasksByList, occurrencesByList, activeSheetDate, todayStr]);

  const todayPendingCount = useMemo(
    () => todayAllRows.filter((r) => r.status === 'pending').length,
    [todayAllRows]
  );

  const tomorrowPendingCount = useMemo(() => {
    return buildDailySheetRows(activeTasks, allOccurrences, tomorrowStr, todayStr).filter(
      (r) => r.status === 'pending'
    ).length;
  }, [activeTasks, allOccurrences, tomorrowStr, todayStr]);

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  // Reminder scheduler hook
  const handleLogReminder = useCallback(
    (entry: {
      taskId?: string;
      listId?: string;
      title: string;
      body: string;
      type: 'morning' | 'task' | 'evening' | 'snooze';
      scheduledDate: string;
    }) => {
      if (!user) return;
      void logNotificationEntry(user.uid, {
        ...entry,
        isRead: false,
      }).catch(() => {});
    },
    [user]
  );

  useReminders({
    uid: user?.uid ?? null,
    settings: reminderSettings,
    allTasks,
    allOccurrences,
    onLogReminder: handleLogReminder,
  });

  // Keyboard shortcuts
  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inField) {
        const last = undoStackRef.current.shift();
        if (last) {
          e.preventDefault();
          void last.undo().then(() => pushToast('info', 'Action undone.'));
        }
        return;
      }

      if (inField || drawerOpen || editingListSettings || confirmState) return;

      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditingTask(null);
        setDrawerDefaultDate(activeSheetDate);
        setDrawerOpen(true);
      } else if (e.key === '[' && (activeView === 'sheet' || activeView === 'today' || activeView === 'tomorrow')) {
        setActiveView('sheet');
        setSelectedDate((d) => addDaysToDateString(d, -1));
      } else if (e.key === ']' && (activeView === 'sheet' || activeView === 'today' || activeView === 'tomorrow')) {
        setActiveView('sheet');
        setSelectedDate((d) => addDaysToDateString(d, 1));
      } else if (e.key.toLowerCase() === 't') {
        setSelectedDate(todayStr);
      } else if (e.key.toLowerCase() === 'f' && (activeView === 'sheet' || activeView === 'today' || activeView === 'tomorrow')) {
        setFullscreenSheet((prev) => !prev);
      } else if (e.key === 'Escape' && fullscreenSheet) {
        setFullscreenSheet(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, drawerOpen, editingListSettings, confirmState, activeView, activeSheetDate, todayStr, fullscreenSheet, pushToast]);

  // === Mutations ===
  const handleNavigate = useCallback(
    (view: WorkspaceView, listId?: string, dateStr?: string) => {
      if (listId) setActiveListId(listId);
      if (dateStr) setSelectedDate(dateStr);
      setActiveView(view);
      setFullscreenSheet(false);
    },
    []
  );

  const handleSetOccurrenceStatus = useCallback(
    async (row: DailySheetRow, nextStatus: OccurrenceStatus, note?: string) => {
      if (!user) return;
      const prevStatus = row.status;
      const prevNote = row.occurrence?.completionNote;
      // Optional gentle guard if task explicitly enforces subtasks before completion
      if (
        nextStatus === 'completed' &&
        row.task.subtaskRule === 'require_subtasks' &&
        row.task.subtasks &&
        row.task.subtasks.length > 0
      ) {
        const doneIds = new Set(row.occurrence?.completedSubtaskIds ?? []);
        const missing = row.task.subtasks.some((st) => !doneIds.has(st.id));
        if (missing) {
          pushToast('info', 'Complete all subtasks first (or change subtask rule in settings).');
          return;
        }
      }

      const completionEventId =
        nextStatus === 'completed' && prevStatus !== 'completed'
          ? `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
          : undefined;

      try {
        await setOccurrenceStatus(
          user.uid,
          row.task.listId,
          row.task.taskId,
          row.scheduledDate,
          nextStatus,
          note,
          completionEventId ? { completionEventId } : undefined
        );
        if (note === undefined && prevStatus !== nextStatus) {
          const msg =
            nextStatus === 'completed'
              ? `Completed "${row.task.title}".`
              : nextStatus === 'skipped'
                ? `Skipped "${row.task.title}" for ${row.scheduledDate}.`
                : `Marked "${row.task.title}" pending.`;
          registerUndo(msg, async () => {
            await setOccurrenceStatus(
              user.uid,
              row.task.listId,
              row.task.taskId,
              row.scheduledDate,
              prevStatus,
              prevNote
            );
          });

          // Automatic short AI motivation boost when ticking done (if configured & enabled)
          if (
            nextStatus === 'completed' &&
            aiPrefs.enabled &&
            aiPrefs.completionBoostEnabled &&
            aiConfigured &&
            completionEventId
          ) {
            const context = buildAiContextSnapshot(
              lists,
              activeTasks,
              allOccurrences,
              todayStr,
              reminderSettings.timezone
            );
            void askNemotron({
              mode: 'completion_boost',
              message: `User just completed task "${row.task.title}" (${row.task.priority} priority) on ${row.scheduledDate}. Give 1 short energizing line of praise in natural tone.`,
              context,
              motivationStyle: aiPrefs.motivationStyle,
            })
              .then(async (res) => {
                const line = res.reply.trim().slice(0, 320);
                if (!line) return;
                await setOccurrenceStatus(
                  user.uid,
                  row.task.listId,
                  row.task.taskId,
                  row.scheduledDate,
                  'completed',
                  note,
                  { aiMotivation: line, completionEventId }
                );
                pushToast('info', line);
              })
              .catch(() => {
                // Silent fail so task completion never feels broken
              });
          }
        } else if (note !== undefined) {
          pushToast('success', 'Completion note saved.');
        }
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [
      user,
      pushToast,
      registerUndo,
      aiPrefs,
      aiConfigured,
      lists,
      activeTasks,
      allOccurrences,
      todayStr,
      reminderSettings.timezone,
    ]
  );

  const handleToggleSubtask = useCallback(
    async (row: DailySheetRow, subtaskId: string) => {
      if (!user) return;
      const current = row.occurrence?.completedSubtaskIds ?? [];
      const nextIds = current.includes(subtaskId)
        ? current.filter((id) => id !== subtaskId)
        : [...current, subtaskId];
      const allDone =
        Boolean(row.task.subtasks && row.task.subtasks.length > 0) &&
        row.task.subtasks!.every((s) => nextIds.includes(s.id));
      const nextStatus: OccurrenceStatus =
        row.task.subtaskRule === 'auto_complete' && allDone ? 'completed' : row.status;
      try {
        await setOccurrenceStatus(
          user.uid,
          row.task.listId,
          row.task.taskId,
          row.scheduledDate,
          nextStatus,
          undefined,
          { completedSubtaskIds: nextIds }
        );
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, pushToast]
  );

  const handleSavePendingReason = useCallback(
    async (row: DailySheetRow, reason: PendingReason | undefined) => {
      if (!user) return;
      try {
        await setOccurrenceStatus(
          user.uid,
          row.task.listId,
          row.task.taskId,
          row.scheduledDate,
          row.status,
          undefined,
          { pendingReason: reason }
        );
        pushToast('success', reason ? 'Pending reason saved.' : 'Pending reason cleared.');
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, pushToast]
  );

  const handleStartFocus = useCallback((task: TaskTemplate) => {
    setFocusTaskId(task.taskId);
    setActiveView('focus');
    setFullscreenSheet(false);
  }, []);

  const handleMoveTaskToDate = useCallback(
    async (task: TaskTemplate, fromDate: string, toDate: string) => {
      if (!user || fromDate === toDate) return;
      try {
        if (task.recurrenceType === 'once') {
          await updateTaskTemplate(user.uid, task.listId, task.taskId, {
            startDate: toDate,
            endDate: toDate,
          });
          registerUndo(`Moved "${task.title}" to ${toDate}.`, async () => {
            await updateTaskTemplate(user.uid, task.listId, task.taskId, {
              startDate: fromDate,
              endDate: fromDate,
            });
          });
        } else {
          // For recurring task, skip on source day and create a one-time task on target day
          await setOccurrenceStatus(user.uid, task.listId, task.taskId, fromDate, 'skipped');
          await createTaskTemplate(user.uid, task.listId, {
            title: task.title,
            description: task.description,
            notes: task.notes,
            priority: task.priority,
            category: task.category,
            color: task.color,
            checkboxStyleOverride: task.checkboxStyleOverride,
            recurrenceType: 'once',
            selectedWeekdays: [],
            sundayRule: 'include',
            repeatInterval: 1,
            startDate: toDate,
            endDate: toDate,
            reminderTime: task.reminderTime,
            notificationEnabled: task.notificationEnabled,
            reminderLeadMinutes: task.reminderLeadMinutes,
            estimatedMinutes: task.estimatedMinutes,
            sortOrder: (tasksByList[task.listId] ?? []).length,
          });
          pushToast('success', `Shifted "${task.title}" to ${toDate}.`);
        }
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, tasksByList, pushToast, registerUndo]
  );

  const handleCopyWeek = useCallback(
    async (sourceMonday: string, targetMonday: string) => {
      if (!user) return;
      let totalAdded = 0;
      for (let i = 0; i < 7; i++) {
        const src = addDaysToDateString(sourceMonday, i);
        const dst = addDaysToDateString(targetMonday, i);
        const rows = buildDailySheetRows(activeTasks, allOccurrences, src, todayStr);
        const oneTimeOrList = rows.filter((r) => r.task.recurrenceType === 'once');
        if (oneTimeOrList.length === 0) continue;
        // Group by list
        const byList = new Map<string, TaskTemplate[]>();
        for (const r of oneTimeOrList) {
          const arr = byList.get(r.task.listId) ?? [];
          arr.push(r.task);
          byList.set(r.task.listId, arr);
        }
        for (const [lid, listItems] of byList.entries()) {
          totalAdded += await copyTasksToDate(
            user.uid,
            lid,
            listItems,
            dst,
            (tasksByList[lid] ?? []).length
          );
        }
      }
      pushToast(
        'info',
        totalAdded > 0
          ? `Copied ${totalAdded} one-time task${totalAdded === 1 ? '' : 's'} into this week.`
          : 'No one-time tasks found in previous week to copy (recurring tasks repeat automatically).'
      );
    },
    [user, activeTasks, allOccurrences, todayStr, tasksByList, pushToast]
  );

  const handleQuickCaptureInbox = useCallback(
    async (title: string) => {
      if (!user || !activeList) return;
      await createTaskTemplate(user.uid, activeList.listId, {
        title,
        description: '',
        notes: '',
        priority: 'Medium',
        category: 'Inbox',
        color: 'slate',
        checkboxStyleOverride: 'inherit',
        recurrenceType: 'once',
        selectedWeekdays: [],
        sundayRule: 'include',
        repeatInterval: 1,
        startDate: todayStr,
        endDate: todayStr,
        reminderTime: '',
        notificationEnabled: false,
        reminderLeadMinutes: 10,
        isInbox: true,
        sortOrder: (tasksByList[activeList.listId] ?? []).length,
      });
      pushToast('success', `Captured "${title}" in Inbox.`);
    },
    [user, activeList, todayStr, tasksByList, pushToast]
  );

  const handleScheduleInboxTask = useCallback(
    async (task: TaskTemplate, targetListId: string, targetDate: string) => {
      if (!user) return;
      try {
        if (task.listId === targetListId) {
          await updateTaskTemplate(user.uid, task.listId, task.taskId, {
            isInbox: false,
            startDate: targetDate,
            endDate: targetDate,
          });
        } else {
          await createTaskTemplate(user.uid, targetListId, {
            title: task.title,
            description: task.description,
            notes: task.notes,
            priority: task.priority,
            category: task.category === 'Inbox' ? 'Routine' : task.category,
            color: task.color,
            checkboxStyleOverride: task.checkboxStyleOverride,
            recurrenceType: 'once',
            selectedWeekdays: [],
            sundayRule: 'include',
            repeatInterval: 1,
            startDate: targetDate,
            endDate: targetDate,
            reminderTime: task.reminderTime,
            notificationEnabled: true,
            reminderLeadMinutes: task.reminderLeadMinutes,
            isInbox: false,
            sortOrder: (tasksByList[targetListId] ?? []).length,
          });
          await permanentlyDeleteTaskTemplate(user.uid, task.listId, task.taskId);
        }
        pushToast('success', `Scheduled "${task.title}" on ${targetDate}.`);
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, tasksByList, pushToast]
  );

  const handleGenerateJournalAiSummary = useCallback(
    async (entry: {
      localDate: string;
      achieved: string;
      pendingSummary: string;
      pendingReasons: PendingReason[];
      tomorrowFocus: string;
      completedTodayCount: number;
      pendingTodayCount: number;
    }) => {
      if (!aiConfigured) {
        throw new Error('NVIDIA_API_KEY add karein Settings → Secrets me to generate AI reflection summary.');
      }
      const context = buildAiContextSnapshot(
        lists,
        activeTasks,
        allOccurrences,
        entry.localDate,
        reminderSettings.timezone
      );
      const res = await askNemotron({
        mode: 'journal_summary',
        message: `Evening review for ${entry.localDate}. Achieved: ${entry.achieved || '—'}. Pending: ${entry.pendingSummary || '—'}. Reasons: ${entry.pendingReasons.join(', ') || 'none'}. Tomorrow focus: ${entry.tomorrowFocus || '—'}. Stats: ${entry.completedTodayCount} done, ${entry.pendingTodayCount} pending.`,
        context,
        motivationStyle: aiPrefs.motivationStyle,
      });
      return res.reply;
    },
    [aiConfigured, lists, activeTasks, allOccurrences, reminderSettings.timezone, aiPrefs.motivationStyle]
  );

  const handleExecuteAgentAction = useCallback(
    async (action: ProposedAgentAction): Promise<string> => {
      if (!user) throw new Error('Not signed in.');
      const args = action.args;
      const defaultListId = activeList?.listId || lists[0]?.listId;

      const findTaskByQuery = (q: string): TaskTemplate | undefined => {
        const lower = q.trim().toLowerCase();
        if (!lower) return undefined;
        return allTasks.find(
          (t) => !t.isDeleted && t.title.toLowerCase().includes(lower)
        );
      };

      try {
        let resultMsg = '';
        if (action.tool === 'createTask') {
          if (!defaultListId) throw new Error('No task list available.');
          const title = String(args.title ?? '').trim().slice(0, 160);
          if (!title) throw new Error('Missing task title.');
          const listName = String(args.listName ?? '').trim().toLowerCase();
          const matchedList =
            listName && lists.find((l) => l.name.toLowerCase().includes(listName));
          const targetListId = matchedList ? matchedList.listId : defaultListId;
          const rawDate = String(args.date ?? todayStr);
          const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayStr;
          const priority = (
            args.priority === 'High' || args.priority === 'Low' ? args.priority : 'Medium'
          ) as TaskPriority;
          await createTaskTemplate(user.uid, targetListId, {
            title,
            description: String(args.description ?? '').slice(0, 500),
            notes: '',
            priority,
            category: 'Routine',
            color: 'blue',
            checkboxStyleOverride: 'inherit',
            recurrenceType: 'once',
            selectedWeekdays: [],
            sundayRule: 'include',
            repeatInterval: 1,
            startDate: targetDate,
            endDate: targetDate,
            reminderTime: typeof args.reminderTime === 'string' ? args.reminderTime : '',
            notificationEnabled: true,
            reminderLeadMinutes: 10,
            sortOrder: (tasksByList[targetListId] ?? []).length,
          });
          resultMsg = `Created "${title}" for ${targetDate}.`;
        } else if (action.tool === 'completeTask' || action.tool === 'reopenTask') {
          const found = findTaskByQuery(String(args.taskTitle ?? ''));
          if (!found) throw new Error(`Task "${String(args.taskTitle ?? '')}" not found.`);
          const rawDate = String(args.date ?? todayStr);
          const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : todayStr;
          await setOccurrenceStatus(
            user.uid,
            found.listId,
            found.taskId,
            targetDate,
            action.tool === 'completeTask' ? 'completed' : 'pending'
          );
          resultMsg =
            action.tool === 'completeTask'
              ? `Marked "${found.title}" completed.`
              : `Reopened "${found.title}".`;
        } else if (action.tool === 'moveTaskToDate') {
          const found = findTaskByQuery(String(args.taskTitle ?? ''));
          if (!found) throw new Error(`Task "${String(args.taskTitle ?? '')}" not found.`);
          const toDate = String(args.toDate ?? '');
          if (!/^\d{4}-\d{2}-\d{2}$/.test(toDate)) throw new Error('Invalid target date.');
          await handleMoveTaskToDate(found, found.startDate || todayStr, toDate);
          resultMsg = `Moved "${found.title}" to ${toDate}.`;
        } else if (action.tool === 'addSubtask') {
          const found = findTaskByQuery(String(args.taskTitle ?? ''));
          if (!found) throw new Error(`Task "${String(args.taskTitle ?? '')}" not found.`);
          const subTitle = String(args.subtaskTitle ?? '').trim().slice(0, 120);
          if (!subTitle) throw new Error('Missing subtask title.');
          const next = [
            ...(found.subtasks ?? []),
            { id: `sub_${Date.now().toString(36)}`, title: subTitle },
          ];
          await updateTaskTemplate(user.uid, found.listId, found.taskId, { subtasks: next });
          resultMsg = `Added subtask "${subTitle}" to "${found.title}".`;
        } else if (action.tool === 'createTaskList') {
          const name = String(args.name ?? '').trim().slice(0, 60);
          if (!name) throw new Error('Missing list name.');
          await createTaskList(user.uid, name, String(args.description ?? ''), 'list', lists.length);
          resultMsg = `Created list "${name}".`;
        } else if (action.tool === 'createGoal') {
          const title = String(args.title ?? '').trim().slice(0, 140);
          if (!title) throw new Error('Missing goal title.');
          const horizon = (
            ['daily', 'weekly', 'monthly', 'yearly', 'long_term'].includes(String(args.horizon))
              ? String(args.horizon)
              : 'monthly'
          ) as PersonalGoal['horizon'];
          await createGoal(user.uid, {
            title,
            description: String(args.description ?? ''),
            horizon,
            category: 'Personal',
            priority: 'High',
            startDate: todayStr,
            targetDate: typeof args.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.targetDate) ? args.targetDate : todayStr,
            status: 'active',
            progressPercent: 0,
            milestones: [],
            notes: '',
          });
          resultMsg = `Created ${horizon} goal "${title}".`;
        } else if (action.tool === 'createNote') {
          const title = String(args.title ?? '').trim().slice(0, 140);
          const content = String(args.content ?? '').trim().slice(0, 3000);
          if (!title && !content) throw new Error('Empty note.');
          await createVaultNote(user.uid, {
            title: title || 'AI Note',
            content,
            category: 'quick',
          });
          resultMsg = `Saved note "${title || 'AI Note'}" in Vault.`;
        } else if (action.tool === 'deleteTask') {
          const found = findTaskByQuery(String(args.taskTitle ?? ''));
          if (!found) throw new Error(`Task "${String(args.taskTitle ?? '')}" not found.`);
          await updateTaskTemplate(user.uid, found.listId, found.taskId, { isDeleted: true });
          resultMsg = `Moved "${found.title}" to Trash.`;
        } else {
          throw new Error(`Unsupported tool: ${action.tool}`);
        }

        await logAgentAction(user.uid, action.tool, resultMsg, 'executed');
        return resultMsg;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Action failed.';
        await logAgentAction(user.uid, action.tool, `${action.summary} (${msg})`, 'failed');
        throw err;
      }
    },
    [user, activeList, lists, allTasks, tasksByList, todayStr, handleMoveTaskToDate]
  );

  const handleCancelAgentAction = useCallback(
    async (action: ProposedAgentAction) => {
      if (!user) return;
      await logAgentAction(user.uid, action.tool, action.summary, 'cancelled');
    },
    [user]
  );

  const handleQuickAddTask = useCallback(
    async (title: string, targetDate: string) => {
      if (!user || !activeList) return;
      const currentCount = (tasksByList[activeList.listId] ?? []).length;
      try {
        await createTaskTemplate(user.uid, activeList.listId, {
          title,
          description: '',
          notes: '',
          priority: 'Medium',
          category: 'Routine',
          color: activeList.displaySettings.colorTheme === 'emerald' ? 'emerald' : 'blue',
          checkboxStyleOverride: 'inherit',
          recurrenceType: 'once',
          selectedWeekdays: [],
          sundayRule: 'include',
          repeatInterval: 1,
          startDate: targetDate,
          endDate: targetDate,
          reminderTime: '',
          notificationEnabled: true,
          reminderLeadMinutes: 10,
          sortOrder: currentCount,
        });
        pushToast('success', `Added "${title}".`);
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, activeList, tasksByList, pushToast]
  );

  const handleSaveTaskDrawer = useCallback(
    async (input: CreateTaskTemplateInput, taskId?: string) => {
      if (!user) return;
      const targetListId = editingTask?.listId || activeList?.listId;
      if (!targetListId) throw new Error('Create a task list first.');

      if (taskId) {
        await updateTaskTemplate(user.uid, targetListId, taskId, input);
        pushToast('success', 'Task settings updated.');
      } else {
        const count = (tasksByList[targetListId] ?? []).length;
        await createTaskTemplate(user.uid, targetListId, { ...input, sortOrder: count });
        pushToast('success', `Added "${input.title}".`);
      }
    },
    [user, editingTask, activeList, tasksByList, pushToast]
  );

  const handleRenameTask = useCallback(
    async (task: TaskTemplate, nextTitle: string) => {
      if (!user) return;
      const prevTitle = task.title;
      try {
        await updateTaskTemplate(user.uid, task.listId, task.taskId, { title: nextTitle });
        registerUndo(`Renamed to "${nextTitle}".`, async () => {
          await updateTaskTemplate(user.uid, task.listId, task.taskId, { title: prevTitle });
        });
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, pushToast, registerUndo]
  );

  const handleReorderRows = useCallback(
    async (orderedTaskIds: string[]) => {
      if (!user || !activeList) return;
      try {
        await reorderTaskTemplates(user.uid, activeList.listId, orderedTaskIds);
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, activeList, pushToast]
  );

  const handleDuplicateTask = useCallback(
    async (task: TaskTemplate) => {
      if (!user) return;
      try {
        const count = (tasksByList[task.listId] ?? []).length;
        await createTaskTemplate(user.uid, task.listId, {
          title: `${task.title} (Copy)`.slice(0, 160),
          description: task.description,
          notes: task.notes,
          priority: task.priority,
          category: task.category,
          color: task.color,
          checkboxStyleOverride: task.checkboxStyleOverride,
          recurrenceType: task.recurrenceType,
          selectedWeekdays: task.selectedWeekdays,
          sundayRule: task.sundayRule,
          repeatInterval: task.repeatInterval,
          startDate: task.startDate,
          endDate: task.endDate,
          reminderTime: task.reminderTime,
          notificationEnabled: task.notificationEnabled,
          reminderLeadMinutes: task.reminderLeadMinutes,
          sortOrder: count,
        });
        pushToast('success', 'Task duplicated.');
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, tasksByList, pushToast]
  );

  const handleArchiveTask = useCallback(
    async (task: TaskTemplate) => {
      if (!user) return;
      try {
        await updateTaskTemplate(user.uid, task.listId, task.taskId, { isArchived: true });
        registerUndo(`Archived "${task.title}".`, async () => {
          await updateTaskTemplate(user.uid, task.listId, task.taskId, { isArchived: false });
        });
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, pushToast, registerUndo]
  );

  const handleRequestTrashTask = useCallback(
    (task: TaskTemplate) => {
      if (!user) return;
      setConfirmState({
        title: 'Move task to Recently Deleted?',
        description: `"${task.title}" will be hidden from daily sheets. Past completion history stays preserved, and you can restore it anytime from Task History → Recently Deleted.`,
        confirmLabel: 'Move to Trash',
        destructive: true,
        onConfirm: async () => {
          await updateTaskTemplate(user.uid, task.listId, task.taskId, { isDeleted: true });
          registerUndo(`Moved "${task.title}" to Trash.`, async () => {
            await updateTaskTemplate(user.uid, task.listId, task.taskId, { isDeleted: false });
          });
        },
      });
    },
    [user, registerUndo]
  );

  const handleRestoreTask = useCallback(
    async (task: TaskTemplate) => {
      if (!user) return;
      try {
        await updateTaskTemplate(user.uid, task.listId, task.taskId, { isDeleted: false });
        pushToast('success', `Restored "${task.title}".`);
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, pushToast]
  );

  const handlePermanentDeleteTask = useCallback(
    (task: TaskTemplate) => {
      if (!user) return;
      setConfirmState({
        title: 'Delete task forever?',
        description: `This permanently removes the task template "${task.title}". This action cannot be undone.`,
        confirmLabel: 'Delete forever',
        destructive: true,
        onConfirm: async () => {
          await permanentlyDeleteTaskTemplate(user.uid, task.listId, task.taskId);
          pushToast('success', `Permanently deleted "${task.title}".`);
        },
      });
    },
    [user, pushToast]
  );

  const handleCopyFromDate = useCallback(
    async (sourceDate: string) => {
      if (!user || !activeList) return;
      const listTasks = tasksByList[activeList.listId] ?? [];
      const listOccs = occurrencesByList[activeList.listId] ?? [];
      const sourceRows = buildDailySheetRows(listTasks, listOccs, sourceDate, todayStr);
      if (sourceRows.length === 0) {
        pushToast('info', `No tasks found on ${sourceDate} to copy.`);
        return;
      }
      try {
        const added = await copyTasksToDate(
          user.uid,
          activeList.listId,
          sourceRows.map((r) => r.task),
          activeSheetDate,
          listTasks.length
        );
        pushToast('success', `Copied ${added} task${added === 1 ? '' : 's'} to ${activeSheetDate}.`);
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, activeList, tasksByList, occurrencesByList, todayStr, activeSheetDate, pushToast]
  );

  const handleCarryForwardPending = useCallback(async () => {
    if (!user || !activeList) return;
    const pendingTasks = activeSheetRows
      .filter((r) => r.status === 'pending')
      .map((r) => r.task);
    if (pendingTasks.length === 0) return;
    const target = addDaysToDateString(activeSheetDate, 1);
    try {
      const added = await copyTasksToDate(
        user.uid,
        activeList.listId,
        pendingTasks,
        target,
        (tasksByList[activeList.listId] ?? []).length
      );
      pushToast('success', `Carried ${added} pending task${added === 1 ? '' : 's'} to ${target}.`);
    } catch (err) {
      pushToast('error', getFirebaseErrorMessage(err));
    }
  }, [user, activeList, activeSheetRows, activeSheetDate, tasksByList, pushToast]);

  const handleSaveListSettings = useCallback(
    async (listId: string, name: string, settings: ListDisplaySettings) => {
      if (!user) return;
      try {
        await updateTaskList(user.uid, listId, { name, displaySettings: settings });
        pushToast('success', 'List settings saved.');
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, pushToast]
  );

  const handleCreateList = useCallback(
    async (name: string, description: string) => {
      if (!user) return;
      try {
        const id = await createTaskList(user.uid, name, description, 'list', lists.length);
        setActiveListId(id);
        pushToast('success', `Created list "${name}".`);
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, lists.length, pushToast]
  );

  const handleDuplicateList = useCallback(
    async (list: TaskList) => {
      if (!user) return;
      try {
        const id = await duplicateTaskList(user.uid, list, tasksByList[list.listId] ?? []);
        setActiveListId(id);
        pushToast('success', `Duplicated "${list.name}".`);
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, tasksByList, pushToast]
  );

  const handleArchiveList = useCallback(
    async (list: TaskList) => {
      if (!user) return;
      try {
        await updateTaskList(user.uid, list.listId, { isArchived: !list.isArchived });
        pushToast('success', list.isArchived ? `Restored "${list.name}".` : `Archived "${list.name}".`);
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, pushToast]
  );

  const handleRequestDeleteList = useCallback(
    (list: TaskList) => {
      if (!user) return;
      setConfirmState({
        title: `Delete "${list.name}"?`,
        description: 'This deletes the list container record. Consider archiving it instead if you want to keep browsing it in Task History.',
        confirmLabel: 'Delete list',
        destructive: true,
        onConfirm: async () => {
          await deleteTaskListRecord(user.uid, list.listId);
          pushToast('success', `Deleted list "${list.name}".`);
        },
      });
    },
    [user, pushToast]
  );

  const handleSaveReminderSettings = useCallback(
    async (next: ReminderSettings) => {
      if (!user) return;
      await saveSettingsDoc(user.uid, 'reminder_settings', next as unknown as Record<string, unknown>);
      setReminderSettings(next);
    },
    [user]
  );

  const handleSnoozeNotification = useCallback(
    async (entry: NotificationEntry, minutes: number) => {
      if (!user) return;
      const until = new Date(Date.now() + minutes * 60000);
      try {
        await markNotificationRead(user.uid, entry.notificationId);
        await logNotificationEntry(user.uid, {
          taskId: entry.taskId,
          listId: entry.listId,
          title: `Snoozed: ${entry.title}`,
          body: `Reminder snoozed for ${minutes} min (until ${until.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}).`,
          type: 'snooze',
          scheduledDate: todayStr,
          isRead: false,
          snoozedUntil: until.toISOString(),
        });
        pushToast('info', `Snoozed for ${minutes} minutes.`);
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, todayStr, pushToast]
  );

  const handleSaveAiPrefs = useCallback(
    async (next: AiPreferences) => {
      if (!user) return;
      setAiPrefs(next);
      await saveSettingsDoc(user.uid, 'ai_preferences', next as unknown as Record<string, unknown>);
    },
    [user]
  );

  const handleSaveAiCache = useCallback(
    async (next: AiDailyCache) => {
      if (!user) return;
      setAiDailyCache(next);
      await saveSettingsDoc(user.uid, 'ai_cache', next as unknown as Record<string, unknown>);
    },
    [user]
  );

  const handleGenerateDashboardGreeting = useCallback(async () => {
    if (!user || !aiPrefs.enabled) return;
    try {
      const context = buildAiContextSnapshot(
        lists,
        allTasks,
        allOccurrences,
        todayStr,
        reminderSettings.timezone
      );
      const res = await askNemotron({
        mode: 'greeting',
        context,
        motivationStyle: aiPrefs.motivationStyle,
      });
      await handleSaveAiCache({
        date: todayStr,
        greeting: res.reply,
        model: res.model,
        updatedAt: new Date().toISOString(),
      });
      pushToast('success', 'Daily motivation generated.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Unable to generate greeting.');
    }
  }, [user, aiPrefs, lists, allTasks, allOccurrences, todayStr, reminderSettings.timezone, handleSaveAiCache, pushToast]);

  const handleRequestRestoreBackup = useCallback(
    (payload: ParsedBackupPayload, summary: string) => {
      if (!user) return;
      setConfirmState({
        title: 'Restore backup into Firestore?',
        description: summary,
        confirmLabel: 'Restore backup',
        onConfirm: async () => {
          const result = await restoreBackupToFirestore(user.uid, payload);
          pushToast(
            'success',
            `Restored ${result.listsRestored} lists, ${result.tasksRestored} tasks, and ${result.occurrencesRestored} occurrences.`
          );
        },
      });
    },
    [user, pushToast]
  );

  const handleRequestLogout = useCallback(() => {
    setConfirmState({
      title: 'Sign out of Cadence?',
      description: 'Your task lists, schedules, and history stay safely saved in Cloud Firestore.',
      confirmLabel: 'Logout',
      onConfirm: async () => {
        await logout();
      },
    });
  }, [logout]);

  const handleConfirmExecute = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
    } catch (err) {
      pushToast('error', getFirebaseErrorMessage(err));
    } finally {
      setConfirmBusy(false);
      setConfirmState(null);
    }
  };

  // Loading & Auth Gate
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB] dark:bg-[#0B1120]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthView />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const dateFormat = profile?.preferences.dateFormat ?? 'MMM d, yyyy';
  const timeFormat = profile?.preferences.timeFormat ?? '12h';

  return (
    <div className="min-h-screen flex bg-[#F6F8FB] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
      <WorkspaceSidebar
        activeView={activeView}
        onNavigate={(v) => handleNavigate(v)}
        onRequestLogout={handleRequestLogout}
        profile={profile}
        unreadNotifications={unreadNotifications}
        todayPending={todayPendingCount}
        tomorrowPending={tomorrowPendingCount}
        inboxCount={inboxTasks.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar (mobile menu + quick theme/add) */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white/90 dark:bg-[#0F172A]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate capitalize">
              {activeView === 'home'
                ? 'Home Dashboard'
                : activeView === 'sheet'
                  ? activeList?.name || 'Daily Task Sheet'
                  : activeView === 'weekly'
                    ? 'Weekly Planner'
                    : activeView === 'focus'
                      ? 'Focus Mode'
                      : activeView === 'journal'
                        ? 'Daily Journal'
                        : activeView === 'notes'
                          ? 'Knowledge Vault'
                          : activeView === 'journey'
                            ? 'My Journey'
                            : activeView === 'lists'
                              ? 'All Task Lists'
                              : activeView === 'ai'
                                ? 'AI Personal Agent'
                                : activeView}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = toggleThemeLocal();
                if (profile) {
                  void savePreferences({ ...profile.preferences, theme: next }).catch(() => {});
                }
              }}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setDrawerDefaultDate(activeSheetDate);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add task</span>
            </button>
          </div>
        </header>

        {/* Offline Banner */}
        {!isOnline && (
          <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900/70 flex items-center justify-center gap-2 text-xs text-amber-800 dark:text-amber-200">
            <WifiOff className="w-3.5 h-3.5" />
            <span>You are offline. Changes will sync once your connection returns.</span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {!listsLoaded ? (
            <div className="py-20 text-center text-sm text-slate-500 dark:text-slate-400">
              Syncing your task sheets from Cloud Firestore...
            </div>
          ) : activeView === 'home' ? (
            <HomeDashboardView
              ownerName={profile?.name || user.displayName || 'Owner'}
              lists={lists}
              allTasks={allTasks}
              allOccurrences={allOccurrences}
              todayStr={todayStr}
              dateFormat={dateFormat}
              timeFormat={timeFormat}
              globalQuery={globalQuery}
              onGlobalQueryChange={setGlobalQuery}
              aiPrefs={aiPrefs}
              aiDailyCache={aiDailyCache}
              aiConfigured={aiConfigured}
              onNavigate={handleNavigate}
              onOpenNewTask={() => {
                setEditingTask(null);
                setDrawerDefaultDate(todayStr);
                setDrawerOpen(true);
              }}
              onOpenTaskSettings={(task) => {
                setEditingTask(task);
                setDrawerDefaultDate(task.startDate || todayStr);
                setDrawerOpen(true);
              }}
              onSetStatus={(row, st) => handleSetOccurrenceStatus(row, st)}
              onRequestAiGreeting={handleGenerateDashboardGreeting}
            />
          ) : (activeView === 'sheet' || activeView === 'today' || activeView === 'tomorrow') && activeList ? (
            <SpreadsheetTaskSheet
              activeList={activeList}
              allLists={lists}
              selectedDate={activeSheetDate}
              todayStr={todayStr}
              rows={activeSheetRows}
              fullscreen={fullscreenSheet}
              onToggleFullscreen={() => setFullscreenSheet((p) => !p)}
              onSelectList={(id) => setActiveListId(id)}
              onSelectDate={(d) => {
                setSelectedDate(d);
                if (activeView !== 'sheet') setActiveView('sheet');
              }}
              onAddQuickTask={handleQuickAddTask}
              onOpenNewTaskDrawer={() => {
                setEditingTask(null);
                setDrawerDefaultDate(activeSheetDate);
                setDrawerOpen(true);
              }}
              onOpenTaskSettings={(task) => {
                setEditingTask(task);
                setDrawerDefaultDate(activeSheetDate);
                setDrawerOpen(true);
              }}
              onOpenListSettings={(list) => setEditingListSettings(list)}
              onSetStatus={handleSetOccurrenceStatus}
              onRenameTask={handleRenameTask}
              onReorderRows={handleReorderRows}
              onCopyFromDate={handleCopyFromDate}
              onCarryForwardPending={handleCarryForwardPending}
              onStartFocus={handleStartFocus}
              onToggleSubtask={handleToggleSubtask}
              onSavePendingReason={handleSavePendingReason}
              onNotify={(type, msg) => pushToast(type, msg)}
            />
          ) : activeView === 'weekly' ? (
            <WeeklyPlannerView
              lists={lists}
              allTasks={activeTasks}
              allOccurrences={allOccurrences}
              todayStr={todayStr}
              dailyCapacityMinutes={reminderSettings.dailyCapacityMinutes || 480}
              onSetStatus={(row, st) => handleSetOccurrenceStatus(row, st)}
              onMoveTaskToDate={handleMoveTaskToDate}
              onCopyWeek={handleCopyWeek}
              onOpenNewTaskAtDate={(dateStr) => {
                setEditingTask(null);
                setDrawerDefaultDate(dateStr);
                setDrawerOpen(true);
              }}
              onOpenTaskSettings={(task) => {
                setEditingTask(task);
                setDrawerDefaultDate(task.startDate || todayStr);
                setDrawerOpen(true);
              }}
            />
          ) : activeView === 'focus' ? (
            <FocusModeView
              todayStr={todayStr}
              todayRows={todayAllRows}
              initialTaskId={focusTaskId}
              sessions={focusSessions}
              onSaveSession={async (sess) => {
                await recordFocusSession(user.uid, sess);
              }}
              onSetStatus={(row, st) => handleSetOccurrenceStatus(row, st)}
              onNotify={(type, msg) => pushToast(type, msg)}
            />
          ) : activeView === 'inbox' ? (
            <InboxView
              inboxTasks={inboxTasks}
              lists={lists}
              todayStr={todayStr}
              onQuickCapture={handleQuickCaptureInbox}
              onScheduleTask={handleScheduleInboxTask}
              onDeleteTask={handleRequestTrashTask}
            />
          ) : activeView === 'goals' ? (
            <GoalsView
              goals={goals}
              allTasks={allTasks}
              todayStr={todayStr}
              onCreateGoal={async (input) => {
                await createGoal(user.uid, input);
                pushToast('success', `Goal "${input.title}" created.`);
              }}
              onUpdateGoal={async (goalId, updates) => {
                await updateGoal(user.uid, goalId, updates);
              }}
              onDeleteGoal={(goal) => {
                setConfirmState({
                  title: 'Delete goal?',
                  description: `Remove "${goal.title}" and its milestones? Linked tasks will remain untouched.`,
                  confirmLabel: 'Delete goal',
                  destructive: true,
                  onConfirm: async () => {
                    await deleteGoal(user.uid, goal.goalId);
                    pushToast('success', 'Goal deleted.');
                  },
                });
              }}
            />
          ) : activeView === 'journal' ? (
            <DailyJournalView
              todayStr={todayStr}
              entries={journalEntries}
              allTasks={activeTasks}
              allOccurrences={allOccurrences}
              onSaveEntry={async (entry) => {
                await saveJournalEntry(user.uid, entry);
              }}
              onGenerateAiSummary={handleGenerateJournalAiSummary}
              onNotify={(type, msg) => pushToast(type, msg)}
            />
          ) : activeView === 'notes' ? (
            <VaultView
              notes={vaultNotes}
              allTasks={allTasks}
              goals={goals}
              onCreateNote={async (input) => {
                await createVaultNote(user.uid, input);
                pushToast('success', 'Saved to Knowledge Vault.');
              }}
              onDeleteNote={(note) => {
                setConfirmState({
                  title: 'Delete note?',
                  description: `Remove "${note.title}" permanently from your Knowledge Vault?`,
                  confirmLabel: 'Delete',
                  destructive: true,
                  onConfirm: async () => {
                    await deleteVaultNote(user.uid, note.noteId);
                    pushToast('success', 'Note deleted.');
                  },
                });
              }}
            />
          ) : activeView === 'journey' ? (
            <JourneyView
              allTasks={allTasks}
              allOccurrences={allOccurrences}
              journalEntries={journalEntries}
              focusSessions={focusSessions}
              goals={goals}
              dateFormat={dateFormat}
            />
          ) : activeView === 'calendar' ? (
            <WorkspaceCalendarView
              lists={lists}
              allTasks={activeTasks}
              allOccurrences={allOccurrences}
              todayStr={todayStr}
              dateFormat={dateFormat}
              timeFormat={timeFormat}
              onSetStatus={(row, st) => handleSetOccurrenceStatus(row, st)}
              onOpenSheetAtDate={(dateStr, listId) => handleNavigate('sheet', listId, dateStr)}
              onOpenNewTaskAtDate={(dateStr) => {
                setEditingTask(null);
                setDrawerDefaultDate(dateStr);
                setDrawerOpen(true);
              }}
              onOpenTaskSettings={(task) => {
                setEditingTask(task);
                setDrawerDefaultDate(task.startDate || todayStr);
                setDrawerOpen(true);
              }}
            />
          ) : activeView === 'lists' ? (
            <AllListsView
              lists={lists}
              tasksByList={tasksByList}
              occurrencesByList={occurrencesByList}
              todayStr={todayStr}
              onCreateList={handleCreateList}
              onOpenList={(id) => handleNavigate('sheet', id, todayStr)}
              onOpenListSettings={(list) => setEditingListSettings(list)}
              onDuplicateList={handleDuplicateList}
              onArchiveList={handleArchiveList}
              onDeleteList={handleRequestDeleteList}
            />
          ) : activeView === 'history' ? (
            <WorkspaceHistoryView
              lists={lists}
              allTasks={allTasks}
              allOccurrences={allOccurrences}
              todayStr={todayStr}
              dateFormat={dateFormat}
              timeFormat={timeFormat}
              onRestoreTask={handleRestoreTask}
              onPermanentDeleteTask={handlePermanentDeleteTask}
              onOpenSheetAtDate={(dateStr, listId) => handleNavigate('sheet', listId, dateStr)}
              onNotify={(type, msg) => pushToast(type, msg)}
            />
          ) : activeView === 'analytics' ? (
            <AnalyticsView
              lists={lists}
              allTasks={activeTasks}
              allOccurrences={allOccurrences}
              todayStr={todayStr}
              focusSessions={focusSessions}
              journalEntries={journalEntries}
              goals={goals}
            />
          ) : activeView === 'ai' ? (
            <AiMotivationView
              lists={lists}
              allTasks={activeTasks}
              allOccurrences={allOccurrences}
              todayStr={todayStr}
              timezone={reminderSettings.timezone}
              aiPrefs={aiPrefs}
              dailyCache={aiDailyCache}
              agentActions={agentActions}
              onSaveAiPrefs={handleSaveAiPrefs}
              onSaveDailyCache={handleSaveAiCache}
              onExecuteAgentAction={handleExecuteAgentAction}
              onCancelAgentAction={handleCancelAgentAction}
              onNotify={(type, msg) => pushToast(type, msg)}
            />
          ) : activeView === 'notifications' ? (
            <NotificationsView
              settings={reminderSettings}
              entries={notifications}
              onSaveSettings={handleSaveReminderSettings}
              onMarkRead={(id) => markNotificationRead(user.uid, id)}
              onDelete={(id) => deleteNotificationEntry(user.uid, id)}
              onSnooze={handleSnoozeNotification}
              onNotify={(type, msg) => pushToast(type, msg)}
            />
          ) : activeView === 'settings' ? (
            <WorkspaceSettingsView
              profile={profile}
              lists={lists}
              allTasks={allTasks}
              allOccurrences={allOccurrences}
              onSaveProfileName={saveProfileName}
              onSavePreferences={savePreferences}
              onRequestRestoreBackup={handleRequestRestoreBackup}
              onNavigate={(v) => handleNavigate(v)}
              onRequestLogout={handleRequestLogout}
              onNotify={(type, msg) => pushToast(type, msg)}
            />
          ) : (
            <WorkspaceProfileView
              user={user}
              profile={profile}
              lists={lists}
              allTasks={allTasks}
              allOccurrences={allOccurrences}
              dateFormat={dateFormat}
              onResendVerification={resendVerificationEmail}
              onRefreshVerification={refreshVerificationStatus}
              onRequestLogout={handleRequestLogout}
              onNotify={(type, msg) => pushToast(type, msg)}
            />
          )}
        </main>
      </div>

      {/* Drawers & Modals */}
      <MorningMotivationModal
        open={showMotivationModal && listsLoaded}
        ownerName={profile?.name || user.displayName || 'Owner'}
        todayStr={todayStr}
        todayStats={todayAllStats}
        yesterdayStats={yesterdayAllStats}
        topPendingTitle={todayAllRows.find((r) => r.status === 'pending')?.task.title}
        aiPrefs={aiPrefs}
        aiDailyCache={aiDailyCache}
        aiConfigured={aiConfigured}
        onGenerateGreeting={handleGenerateDashboardGreeting}
        onDismiss={(hideForToday) => {
          setShowMotivationModal(false);
          if (hideForToday) {
            try {
              window.localStorage.setItem(`cadence-hide-greeting-${todayStr}`, '1');
            } catch {
              // ignore storage errors
            }
          }
        }}
        onOpenAiChat={() => handleNavigate('ai')}
        onOpenSheet={() => handleNavigate('sheet')}
      />

      <TaskSettingsDrawer
        task={editingTask}
        open={drawerOpen}
        defaultDate={drawerDefaultDate}
        goals={goals}
        onClose={() => {
          setDrawerOpen(false);
          setEditingTask(null);
        }}
        onSave={handleSaveTaskDrawer}
        onDuplicate={handleDuplicateTask}
        onArchive={handleArchiveTask}
        onDelete={handleRequestTrashTask}
      />

      <ListSettingsModal
        list={editingListSettings}
        onClose={() => setEditingListSettings(null)}
        onSave={handleSaveListSettings}
      />

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        destructive={confirmState?.destructive}
        busy={confirmBusy}
        onConfirm={handleConfirmExecute}
        onCancel={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <WorkspaceShell />
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
