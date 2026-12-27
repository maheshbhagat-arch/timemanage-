import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Moon, Plus, Sun, WifiOff } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { AuthView } from './components/AuthView';
import { WorkspaceSidebar } from './components/WorkspaceSidebar';
import { HomeDashboardView } from './components/HomeDashboardView';
import { SpreadsheetTaskSheet } from './components/SpreadsheetTaskSheet';
import { WorkspaceCalendarView } from './components/WorkspaceCalendarView';
import { AllListsView } from './components/AllListsView';
import { WorkspaceHistoryView } from './components/WorkspaceHistoryView';
import { AnalyticsView } from './components/AnalyticsView';
import { AiMotivationView } from './components/AiMotivationView';
import { NotificationsView } from './components/NotificationsView';
import {
  WorkspaceSettingsView,
  type ParsedBackupPayload,
} from './components/WorkspaceSettingsView';
import { WorkspaceProfileView } from './components/WorkspaceProfileView';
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
import { askNemotron, fetchAiStatus } from './services/aiService';
import { getFirebaseErrorMessage } from './lib/firebase';
import type { ToastMessage } from './types';
import {
  DEFAULT_AI_PREFERENCES,
  DEFAULT_REMINDER_SETTINGS,
  type AiDailyCache,
  type AiPreferences,
  type DailySheetRow,
  type ListDisplaySettings,
  type NotificationEntry,
  type OccurrenceStatus,
  type ReminderSettings,
  type TaskList,
  type TaskOccurrence,
  type TaskTemplate,
  type WorkspaceView,
} from './types/workspace';
import {
  buildAiContextSnapshot,
  buildDailySheetRows,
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

  // Drawers & Modals
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskTemplate | null>(null);
  const [drawerDefaultDate, setDrawerDefaultDate] = useState<string>(todayStr);
  const [editingListSettings, setEditingListSettings] = useState<TaskList | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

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
      setActiveListId('');
      starterCreatedRef.current = false;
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

    return () => {
      active = false;
      unsubLists();
      unsubNotifs();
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

  const activeSheetRows = useMemo(() => {
    if (!activeList) return [];
    return buildDailySheetRows(
      tasksByList[activeList.listId] ?? [],
      occurrencesByList[activeList.listId] ?? [],
      activeSheetDate,
      todayStr
    );
  }, [activeList, tasksByList, occurrencesByList, activeSheetDate, todayStr]);

  const todayPendingCount = useMemo(() => {
    return buildDailySheetRows(allTasks, allOccurrences, todayStr, todayStr).filter(
      (r) => r.status === 'pending'
    ).length;
  }, [allTasks, allOccurrences, todayStr]);

  const tomorrowPendingCount = useMemo(() => {
    return buildDailySheetRows(allTasks, allOccurrences, tomorrowStr, todayStr).filter(
      (r) => r.status === 'pending'
    ).length;
  }, [allTasks, allOccurrences, tomorrowStr, todayStr]);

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
      try {
        await setOccurrenceStatus(
          user.uid,
          row.task.listId,
          row.task.taskId,
          row.scheduledDate,
          nextStatus,
          note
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
        } else if (note !== undefined) {
          pushToast('success', 'Completion note saved.');
        }
      } catch (err) {
        pushToast('error', getFirebaseErrorMessage(err));
      }
    },
    [user, pushToast, registerUndo]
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
                  : activeView === 'lists'
                    ? 'All Task Lists'
                    : activeView === 'ai'
                      ? 'AI Motivation'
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
              onNotify={(type, msg) => pushToast(type, msg)}
            />
          ) : activeView === 'calendar' ? (
            <WorkspaceCalendarView
              lists={lists}
              allTasks={allTasks}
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
              allTasks={allTasks}
              allOccurrences={allOccurrences}
              todayStr={todayStr}
            />
          ) : activeView === 'ai' ? (
            <AiMotivationView
              lists={lists}
              allTasks={allTasks}
              allOccurrences={allOccurrences}
              todayStr={todayStr}
              timezone={reminderSettings.timezone}
              aiPrefs={aiPrefs}
              dailyCache={aiDailyCache}
              onSaveAiPrefs={handleSaveAiPrefs}
              onSaveDailyCache={handleSaveAiCache}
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
      <TaskSettingsDrawer
        task={editingTask}
        open={drawerOpen}
        defaultDate={drawerDefaultDate}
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
