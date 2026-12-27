import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_AI_PREFERENCES,
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_REMINDER_SETTINGS,
  type AiDailyCache,
  type AiPreferences,
  type ListDisplaySettings,
  type NotificationEntry,
  type OccurrenceStatus,
  type ReminderSettings,
  type TaskList,
  type TaskOccurrence,
  type TaskTemplate,
} from '../types/workspace';
import { getDeterministicOccurrenceId } from '../utils/recurrenceEngine';

function toDateOrNull(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function mapDisplaySettings(raw: unknown): ListDisplaySettings {
  const ds = (raw ?? {}) as Partial<ListDisplaySettings>;
  return {
    showSerialNumber: typeof ds.showSerialNumber === 'boolean' ? ds.showSerialNumber : DEFAULT_DISPLAY_SETTINGS.showSerialNumber,
    checkboxStyle:
      ds.checkboxStyle === 'circle' || ds.checkboxStyle === 'minimal' || ds.checkboxStyle === 'toggle'
        ? ds.checkboxStyle
        : 'square',
    showPriority: typeof ds.showPriority === 'boolean' ? ds.showPriority : DEFAULT_DISPLAY_SETTINGS.showPriority,
    showTime: typeof ds.showTime === 'boolean' ? ds.showTime : DEFAULT_DISPLAY_SETTINGS.showTime,
    rowSpacing: ds.rowSpacing === 'compact' || ds.rowSpacing === 'spacious' ? ds.rowSpacing : 'comfortable',
    fontSize: ds.fontSize === 'sm' || ds.fontSize === 'lg' ? ds.fontSize : 'base',
    tableDensity: ds.tableDensity === 'dense' || ds.tableDensity === 'relaxed' ? ds.tableDensity : 'normal',
    tableLayout: ds.tableLayout === 'clean' || ds.tableLayout === 'striped' ? ds.tableLayout : 'grid',
    showCompletionPercent:
      typeof ds.showCompletionPercent === 'boolean'
        ? ds.showCompletionPercent
        : DEFAULT_DISPLAY_SETTINGS.showCompletionPercent,
    graphStyle: ds.graphStyle === 'bar' || ds.graphStyle === 'ring' ? ds.graphStyle : 'donut',
    colorTheme:
      ds.colorTheme === 'slate' ||
      ds.colorTheme === 'emerald' ||
      ds.colorTheme === 'indigo' ||
      ds.colorTheme === 'teal'
        ? ds.colorTheme
        : 'blue',
  };
}

function mapListDoc(id: string, d: DocumentData): TaskList {
  return {
    listId: id,
    userId: String(d.userId ?? ''),
    name: String(d.name ?? 'Untitled List'),
    description: String(d.description ?? ''),
    icon: String(d.icon ?? 'list'),
    sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 0,
    isArchived: Boolean(d.isArchived),
    displaySettings: mapDisplaySettings(d.displaySettings),
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

function mapTaskTemplateDoc(id: string, d: DocumentData): TaskTemplate {
  return {
    taskId: id,
    listId: String(d.listId ?? ''),
    userId: String(d.userId ?? ''),
    title: String(d.title ?? ''),
    description: String(d.description ?? ''),
    notes: String(d.notes ?? ''),
    priority: d.priority === 'High' || d.priority === 'Low' ? d.priority : 'Medium',
    category: String(d.category ?? 'General'),
    color: String(d.color ?? 'blue'),
    checkboxStyleOverride:
      d.checkboxStyleOverride === 'square' ||
      d.checkboxStyleOverride === 'circle' ||
      d.checkboxStyleOverride === 'minimal' ||
      d.checkboxStyleOverride === 'toggle'
        ? d.checkboxStyleOverride
        : 'inherit',
    recurrenceType:
      d.recurrenceType === 'daily' ||
      d.recurrenceType === 'weekdays' ||
      d.recurrenceType === 'weekly' ||
      d.recurrenceType === 'custom'
        ? d.recurrenceType
        : 'once',
    selectedWeekdays: Array.isArray(d.selectedWeekdays)
      ? d.selectedWeekdays.filter((n): n is number => typeof n === 'number' && n >= 0 && n <= 6)
      : [1, 2, 3, 4, 5, 6],
    sundayRule:
      d.sundayRule === 'include' || d.sundayRule === 'sunday_only' || d.sundayRule === 'manual'
        ? d.sundayRule
        : 'holiday',
    repeatInterval: typeof d.repeatInterval === 'number' && d.repeatInterval >= 1 ? d.repeatInterval : 1,
    startDate: String(d.startDate ?? ''),
    endDate: String(d.endDate ?? ''),
    reminderTime: String(d.reminderTime ?? ''),
    notificationEnabled: typeof d.notificationEnabled === 'boolean' ? d.notificationEnabled : true,
    reminderLeadMinutes: typeof d.reminderLeadMinutes === 'number' ? d.reminderLeadMinutes : 10,
    sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : 0,
    estimatedMinutes: typeof d.estimatedMinutes === 'number' ? d.estimatedMinutes : undefined,
    subtasks: Array.isArray(d.subtasks) ? d.subtasks : [],
    subtaskRule:
      d.subtaskRule === 'require_subtasks' || d.subtaskRule === 'auto_complete'
        ? d.subtaskRule
        : 'manual',
    goalId: typeof d.goalId === 'string' ? d.goalId : undefined,
    isInbox: Boolean(d.isInbox),
    isArchived: Boolean(d.isArchived),
    isDeleted: Boolean(d.isDeleted),
    deletedAt: toDateOrNull(d.deletedAt),
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

function mapOccurrenceDoc(id: string, d: DocumentData): TaskOccurrence {
  return {
    occurrenceId: id,
    taskId: String(d.taskId ?? ''),
    listId: String(d.listId ?? ''),
    userId: String(d.userId ?? ''),
    scheduledDate: String(d.scheduledDate ?? ''),
    status: d.status === 'completed' || d.status === 'skipped' ? d.status : 'pending',
    completedAt: toDateOrNull(d.completedAt),
    completionNote: String(d.completionNote ?? ''),
    completedSubtaskIds: Array.isArray(d.completedSubtaskIds)
      ? d.completedSubtaskIds.filter((x): x is string => typeof x === 'string')
      : [],
    pendingReason: typeof d.pendingReason === 'string' ? (d.pendingReason as TaskOccurrence['pendingReason']) : undefined,
    pendingReasonNote: typeof d.pendingReasonNote === 'string' ? d.pendingReasonNote : undefined,
    aiMotivation: typeof d.aiMotivation === 'string' ? d.aiMotivation : undefined,
    completionEventId: typeof d.completionEventId === 'string' ? d.completionEventId : undefined,
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

function mapNotificationDoc(id: string, d: DocumentData): NotificationEntry {
  return {
    notificationId: id,
    userId: String(d.userId ?? ''),
    taskId: typeof d.taskId === 'string' ? d.taskId : undefined,
    listId: typeof d.listId === 'string' ? d.listId : undefined,
    title: String(d.title ?? ''),
    body: String(d.body ?? ''),
    type:
      d.type === 'morning' || d.type === 'task' || d.type === 'evening' || d.type === 'snooze'
        ? d.type
        : 'system',
    scheduledDate: String(d.scheduledDate ?? ''),
    isRead: Boolean(d.isRead),
    snoozedUntil: typeof d.snoozedUntil === 'string' ? d.snoozedUntil : undefined,
    createdAt: toDateOrNull(d.createdAt),
  };
}

// === LISTS ===
export function subscribeToLists(
  uid: string,
  onData: (lists: TaskList[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/lists`;
  const q = query(collection(db, 'users', uid, 'lists'), where('userId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => mapListDoc(d.id, d.data())).sort((a, b) => a.sortOrder - b.sortOrder);
      onData(items);
    },
    (error) => {
      if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // forwarded
      }
    }
  );
}

export async function createTaskList(
  uid: string,
  name: string,
  description = '',
  icon = 'list',
  sortOrder = 0,
  displaySettings: ListDisplaySettings = DEFAULT_DISPLAY_SETTINGS
): Promise<string> {
  const listId = makeId('list');
  const path = `users/${uid}/lists/${listId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'lists', listId), {
      listId,
      userId: uid,
      name: name.trim().slice(0, 60) || 'New List',
      description: description.trim().slice(0, 240),
      icon: icon.slice(0, 32),
      sortOrder,
      isArchived: false,
      displaySettings,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return listId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function ensureStarterList(uid: string): Promise<string> {
  const snap = await getDocs(
    query(collection(db, 'users', uid, 'lists'), where('userId', '==', uid), limit(5))
  );
  if (!snap.empty) {
    return snap.docs[0].id;
  }
  return createTaskList(
    uid,
    'Daily Routine',
    'Core habits and scheduled tasks tracked every day.',
    'calendar-check',
    0,
    DEFAULT_DISPLAY_SETTINGS
  );
}

export async function updateTaskList(
  uid: string,
  listId: string,
  updates: Partial<{
    name: string;
    description: string;
    icon: string;
    sortOrder: number;
    isArchived: boolean;
    displaySettings: ListDisplaySettings;
  }>
): Promise<void> {
  const path = `users/${uid}/lists/${listId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 60);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 240);
    if (updates.icon !== undefined) payload.icon = updates.icon.slice(0, 32);
    if (updates.sortOrder !== undefined) payload.sortOrder = updates.sortOrder;
    if (updates.isArchived !== undefined) payload.isArchived = updates.isArchived;
    if (updates.displaySettings !== undefined) payload.displaySettings = updates.displaySettings;
    await updateDoc(doc(db, 'users', uid, 'lists', listId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function duplicateTaskList(uid: string, source: TaskList, sourceTasks: TaskTemplate[]): Promise<string> {
  const newListId = await createTaskList(
    uid,
    `${source.name} (Copy)`.slice(0, 60),
    source.description,
    source.icon,
    source.sortOrder + 1,
    source.displaySettings
  );
  const active = sourceTasks.filter((t) => !t.isDeleted);
  for (const t of active.slice(0, 50)) {
    await createTaskTemplate(uid, newListId, {
      title: t.title,
      description: t.description,
      notes: t.notes,
      priority: t.priority,
      category: t.category,
      color: t.color,
      checkboxStyleOverride: t.checkboxStyleOverride,
      recurrenceType: t.recurrenceType,
      selectedWeekdays: t.selectedWeekdays,
      sundayRule: t.sundayRule,
      repeatInterval: t.repeatInterval,
      startDate: t.startDate,
      endDate: t.endDate,
      reminderTime: t.reminderTime,
      notificationEnabled: t.notificationEnabled,
      reminderLeadMinutes: t.reminderLeadMinutes,
      sortOrder: t.sortOrder,
    });
  }
  return newListId;
}

export async function deleteTaskListRecord(uid: string, listId: string): Promise<void> {
  const path = `users/${uid}/lists/${listId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'lists', listId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === TASK TEMPLATES ===
export function subscribeToListTasks(
  uid: string,
  listId: string,
  onData: (tasks: TaskTemplate[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/lists/${listId}/tasks`;
  const q = query(
    collection(db, 'users', uid, 'lists', listId, 'tasks'),
    where('userId', '==', uid),
    limit(300)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapTaskTemplateDoc(d.id, d.data()))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      onData(items);
    },
    (error) => {
      if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // forwarded
      }
    }
  );
}

export type CreateTaskTemplateInput = Omit<
  TaskTemplate,
  'taskId' | 'listId' | 'userId' | 'isArchived' | 'isDeleted' | 'deletedAt' | 'createdAt' | 'updatedAt'
>;

export async function createTaskTemplate(
  uid: string,
  listId: string,
  input: CreateTaskTemplateInput
): Promise<string> {
  const taskId = makeId('task');
  const path = `users/${uid}/lists/${listId}/tasks/${taskId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'lists', listId, 'tasks', taskId), {
      taskId,
      listId,
      userId: uid,
      title: input.title.trim().slice(0, 160),
      description: (input.description || '').trim().slice(0, 1500),
      notes: (input.notes || '').trim().slice(0, 2000),
      priority: input.priority,
      category: (input.category || 'General').trim().slice(0, 40),
      color: (input.color || 'blue').slice(0, 20),
      checkboxStyleOverride: input.checkboxStyleOverride || 'inherit',
      recurrenceType: input.recurrenceType,
      selectedWeekdays: input.selectedWeekdays.slice(0, 7),
      sundayRule: input.sundayRule,
      repeatInterval: Math.max(1, Math.min(365, Math.floor(input.repeatInterval || 1))),
      startDate: input.startDate,
      endDate: input.endDate || '',
      reminderTime: input.reminderTime || '',
      notificationEnabled: Boolean(input.notificationEnabled),
      reminderLeadMinutes: Math.max(0, Math.min(1440, Math.floor(input.reminderLeadMinutes || 0))),
      sortOrder: input.sortOrder,
      ...(input.estimatedMinutes !== undefined
        ? { estimatedMinutes: Math.max(5, Math.min(600, Math.round(input.estimatedMinutes))) }
        : {}),
      ...(input.subtasks ? { subtasks: input.subtasks.slice(0, 40) } : {}),
      ...(input.subtaskRule ? { subtaskRule: input.subtaskRule } : {}),
      ...(input.goalId ? { goalId: input.goalId } : {}),
      ...(input.isInbox !== undefined ? { isInbox: input.isInbox } : {}),
      isArchived: false,
      isDeleted: false,
      deletedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskTemplate(
  uid: string,
  listId: string,
  taskId: string,
  updates: Partial<
    Omit<TaskTemplate, 'taskId' | 'listId' | 'userId' | 'createdAt' | 'updatedAt'>
  >
): Promise<void> {
  const path = `users/${uid}/lists/${listId}/tasks/${taskId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 160);
    if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 1500);
    if (updates.notes !== undefined) payload.notes = updates.notes.trim().slice(0, 2000);
    if (updates.priority !== undefined) payload.priority = updates.priority;
    if (updates.category !== undefined) payload.category = updates.category.trim().slice(0, 40);
    if (updates.color !== undefined) payload.color = updates.color.slice(0, 20);
    if (updates.checkboxStyleOverride !== undefined) payload.checkboxStyleOverride = updates.checkboxStyleOverride;
    if (updates.recurrenceType !== undefined) payload.recurrenceType = updates.recurrenceType;
    if (updates.selectedWeekdays !== undefined) payload.selectedWeekdays = updates.selectedWeekdays.slice(0, 7);
    if (updates.sundayRule !== undefined) payload.sundayRule = updates.sundayRule;
    if (updates.repeatInterval !== undefined)
      payload.repeatInterval = Math.max(1, Math.min(365, Math.floor(updates.repeatInterval)));
    if (updates.startDate !== undefined) payload.startDate = updates.startDate;
    if (updates.endDate !== undefined) payload.endDate = updates.endDate;
    if (updates.reminderTime !== undefined) payload.reminderTime = updates.reminderTime;
    if (updates.notificationEnabled !== undefined) payload.notificationEnabled = updates.notificationEnabled;
    if (updates.reminderLeadMinutes !== undefined)
      payload.reminderLeadMinutes = Math.max(0, Math.min(1440, Math.floor(updates.reminderLeadMinutes)));
    if (updates.sortOrder !== undefined) payload.sortOrder = updates.sortOrder;
    if (updates.estimatedMinutes !== undefined)
      payload.estimatedMinutes = Math.max(5, Math.min(600, Math.round(updates.estimatedMinutes)));
    if (updates.subtasks !== undefined) payload.subtasks = updates.subtasks.slice(0, 40);
    if (updates.subtaskRule !== undefined) payload.subtaskRule = updates.subtaskRule;
    if (updates.goalId !== undefined) payload.goalId = updates.goalId;
    if (updates.isInbox !== undefined) payload.isInbox = updates.isInbox;
    if (updates.isArchived !== undefined) payload.isArchived = updates.isArchived;
    if (updates.isDeleted !== undefined) {
      payload.isDeleted = updates.isDeleted;
      payload.deletedAt = updates.isDeleted ? serverTimestamp() : null;
    }
    await updateDoc(doc(db, 'users', uid, 'lists', listId, 'tasks', taskId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderTaskTemplates(
  uid: string,
  listId: string,
  orderedTaskIds: string[]
): Promise<void> {
  const path = `users/${uid}/lists/${listId}/tasks`;
  try {
    const batch = writeBatch(db);
    orderedTaskIds.forEach((taskId, idx) => {
      batch.update(doc(db, 'users', uid, 'lists', listId, 'tasks', taskId), {
        sortOrder: idx,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function permanentlyDeleteTaskTemplate(
  uid: string,
  listId: string,
  taskId: string
): Promise<void> {
  const path = `users/${uid}/lists/${listId}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'lists', listId, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// === DATE-WISE OCCURRENCES (Deterministic ID: {taskId}_{YYYY-MM-DD}) ===
export function subscribeToListOccurrences(
  uid: string,
  listId: string,
  onData: (occurrences: TaskOccurrence[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/lists/${listId}/occurrences`;
  const q = query(
    collection(db, 'users', uid, 'lists', listId, 'occurrences'),
    where('userId', '==', uid),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => mapOccurrenceDoc(d.id, d.data()));
      onData(items);
    },
    (error) => {
      if (onError) onError(error instanceof Error ? error : new Error(String(error)));
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // forwarded
      }
    }
  );
}

export async function setOccurrenceStatus(
  uid: string,
  listId: string,
  taskId: string,
  scheduledDate: string,
  status: OccurrenceStatus,
  completionNote?: string,
  extra?: {
    completedSubtaskIds?: string[];
    pendingReason?: TaskOccurrence['pendingReason'];
    pendingReasonNote?: string;
    aiMotivation?: string;
    completionEventId?: string;
  }
): Promise<string> {
  const occurrenceId = getDeterministicOccurrenceId(taskId, scheduledDate);
  const path = `users/${uid}/lists/${listId}/occurrences/${occurrenceId}`;
  const ref = doc(db, 'users', uid, 'lists', listId, 'occurrences', occurrenceId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingData = snap.data();
      const patch: Record<string, unknown> = {
        status,
        completedAt: status === 'completed' ? serverTimestamp() : null,
        completionNote:
          completionNote !== undefined
            ? completionNote.slice(0, 500)
            : String(existingData.completionNote ?? '').slice(0, 500),
        updatedAt: serverTimestamp(),
      };
      if (extra?.completedSubtaskIds !== undefined) patch.completedSubtaskIds = extra.completedSubtaskIds.slice(0, 40);
      if (extra?.pendingReason !== undefined) patch.pendingReason = extra.pendingReason;
      if (extra?.pendingReasonNote !== undefined) patch.pendingReasonNote = extra.pendingReasonNote.slice(0, 400);
      if (extra?.aiMotivation !== undefined) patch.aiMotivation = extra.aiMotivation.slice(0, 500);
      if (extra?.completionEventId !== undefined) patch.completionEventId = extra.completionEventId.slice(0, 80);
      await updateDoc(ref, patch);
    } else {
      const payload: Record<string, unknown> = {
        occurrenceId,
        taskId,
        listId,
        userId: uid,
        scheduledDate,
        status,
        completedAt: status === 'completed' ? serverTimestamp() : null,
        completionNote: (completionNote ?? '').slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (extra?.completedSubtaskIds !== undefined) payload.completedSubtaskIds = extra.completedSubtaskIds.slice(0, 40);
      if (extra?.pendingReason !== undefined) payload.pendingReason = extra.pendingReason;
      if (extra?.pendingReasonNote !== undefined) payload.pendingReasonNote = extra.pendingReasonNote.slice(0, 400);
      if (extra?.aiMotivation !== undefined) payload.aiMotivation = extra.aiMotivation.slice(0, 500);
      if (extra?.completionEventId !== undefined) payload.completionEventId = extra.completionEventId.slice(0, 80);
      await setDoc(ref, payload);
    }
    return occurrenceId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function copyTasksToDate(
  uid: string,
  listId: string,
  tasksToCopy: TaskTemplate[],
  targetDate: string,
  existingCount: number
): Promise<number> {
  let added = 0;
  for (const t of tasksToCopy) {
    await createTaskTemplate(uid, listId, {
      title: t.title,
      description: t.description,
      notes: t.notes,
      priority: t.priority,
      category: t.category,
      color: t.color,
      checkboxStyleOverride: t.checkboxStyleOverride,
      recurrenceType: 'once',
      selectedWeekdays: [],
      sundayRule: 'include',
      repeatInterval: 1,
      startDate: targetDate,
      endDate: targetDate,
      reminderTime: t.reminderTime,
      notificationEnabled: t.notificationEnabled,
      reminderLeadMinutes: t.reminderLeadMinutes,
      sortOrder: existingCount + added,
    });
    added += 1;
  }
  return added;
}

// === NOTIFICATIONS ===
export function subscribeToNotifications(
  uid: string,
  onData: (items: NotificationEntry[]) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    where('userId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapNotificationDoc(d.id, d.data()))
        .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      onData(items);
    },
    (error) => {
      console.warn('Notifications listener error:', error);
    }
  );
}

export async function logNotificationEntry(
  uid: string,
  entry: Omit<NotificationEntry, 'notificationId' | 'userId' | 'createdAt'>
): Promise<string> {
  const notificationId = makeId('notif');
  const payload: Record<string, unknown> = {
    notificationId,
    userId: uid,
    title: entry.title.slice(0, 140),
    body: entry.body.slice(0, 500),
    type: entry.type,
    scheduledDate: entry.scheduledDate,
    isRead: entry.isRead,
    createdAt: serverTimestamp(),
  };
  if (entry.taskId) payload.taskId = entry.taskId;
  if (entry.listId) payload.listId = entry.listId;
  if (entry.snoozedUntil) payload.snoozedUntil = entry.snoozedUntil;

  await setDoc(doc(db, 'users', uid, 'notifications', notificationId), payload);
  return notificationId;
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), { isRead: true });
}

export async function deleteNotificationEntry(uid: string, notificationId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'notifications', notificationId));
}

// === SETTINGS & DAILY AI GREETING CACHE ===
export async function loadSettingsDoc<T>(uid: string, settingsId: string): Promise<T | null> {
  const snap = await getDoc(doc(db, 'users', uid, 'settings', settingsId));
  return snap.exists() ? (snap.data() as T) : null;
}

export async function saveSettingsDoc(
  uid: string,
  settingsId: string,
  data: Record<string, unknown>
): Promise<void> {
  await setDoc(
    doc(db, 'users', uid, 'settings', settingsId),
    {
      ...data,
      userId: uid,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function loadReminderSettings(uid: string): Promise<ReminderSettings> {
  const data = await loadSettingsDoc<Partial<ReminderSettings>>(uid, 'reminder_settings');
  return { ...DEFAULT_REMINDER_SETTINGS, ...(data ?? {}) };
}

export async function loadAiPreferences(uid: string): Promise<AiPreferences> {
  const data = await loadSettingsDoc<Partial<AiPreferences>>(uid, 'ai_preferences');
  return { ...DEFAULT_AI_PREFERENCES, ...(data ?? {}) };
}

export async function loadAiDailyCache(uid: string): Promise<AiDailyCache | null> {
  const data = await loadSettingsDoc<Partial<AiDailyCache>>(uid, 'ai_cache');
  if (!data || !data.date || !data.greeting) return null;
  return {
    date: String(data.date),
    greeting: String(data.greeting),
    model: String(data.model || 'nvidia/nemotron-3-ultra-550b-a55b'),
    updatedAt: String(data.updatedAt || ''),
  };
}

// === RESTORE FULL JSON BACKUP ===
export async function restoreBackupToFirestore(
  uid: string,
  backup: {
    lists?: Array<Partial<TaskList>>;
    tasks?: Array<Partial<TaskTemplate>>;
    occurrences?: Array<Partial<TaskOccurrence>>;
  }
): Promise<{ listsRestored: number; tasksRestored: number; occurrencesRestored: number }> {
  let listsRestored = 0;
  let tasksRestored = 0;
  let occurrencesRestored = 0;

  for (const l of backup.lists ?? []) {
    if (!l.listId || !l.name) continue;
    await setDoc(doc(db, 'users', uid, 'lists', l.listId), {
      listId: l.listId,
      userId: uid,
      name: String(l.name).slice(0, 60),
      description: String(l.description ?? '').slice(0, 240),
      icon: String(l.icon ?? 'list').slice(0, 32),
      sortOrder: typeof l.sortOrder === 'number' ? l.sortOrder : listsRestored,
      isArchived: Boolean(l.isArchived),
      displaySettings: mapDisplaySettings(l.displaySettings),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    listsRestored += 1;
  }

  for (const t of backup.tasks ?? []) {
    if (!t.taskId || !t.listId || !t.title || !t.startDate) continue;
    await setDoc(doc(db, 'users', uid, 'lists', t.listId, 'tasks', t.taskId), {
      taskId: t.taskId,
      listId: t.listId,
      userId: uid,
      title: String(t.title).slice(0, 160),
      description: String(t.description ?? '').slice(0, 1500),
      notes: String(t.notes ?? '').slice(0, 2000),
      priority: t.priority === 'High' || t.priority === 'Low' ? t.priority : 'Medium',
      category: String(t.category ?? 'General').slice(0, 40),
      color: String(t.color ?? 'blue').slice(0, 20),
      checkboxStyleOverride: t.checkboxStyleOverride ?? 'inherit',
      recurrenceType: t.recurrenceType ?? 'once',
      selectedWeekdays: Array.isArray(t.selectedWeekdays) ? t.selectedWeekdays.slice(0, 7) : [],
      sundayRule: t.sundayRule ?? 'holiday',
      repeatInterval: typeof t.repeatInterval === 'number' ? Math.max(1, t.repeatInterval) : 1,
      startDate: t.startDate,
      endDate: String(t.endDate ?? ''),
      reminderTime: String(t.reminderTime ?? ''),
      notificationEnabled: Boolean(t.notificationEnabled),
      reminderLeadMinutes: typeof t.reminderLeadMinutes === 'number' ? t.reminderLeadMinutes : 10,
      sortOrder: typeof t.sortOrder === 'number' ? t.sortOrder : tasksRestored,
      isArchived: Boolean(t.isArchived),
      isDeleted: Boolean(t.isDeleted),
      deletedAt: t.isDeleted ? serverTimestamp() : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    tasksRestored += 1;
  }

  for (const o of backup.occurrences ?? []) {
    if (!o.taskId || !o.listId || !o.scheduledDate) continue;
    const occId = getDeterministicOccurrenceId(o.taskId, o.scheduledDate);
    const status: OccurrenceStatus =
      o.status === 'completed' || o.status === 'skipped' ? o.status : 'pending';
    await setDoc(doc(db, 'users', uid, 'lists', o.listId, 'occurrences', occId), {
      occurrenceId: occId,
      taskId: o.taskId,
      listId: o.listId,
      userId: uid,
      scheduledDate: o.scheduledDate,
      status,
      completedAt: status === 'completed' ? serverTimestamp() : null,
      completionNote: String(o.completionNote ?? '').slice(0, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    occurrencesRestored += 1;
  }

  return { listsRestored, tasksRestored, occurrencesRestored };
}
