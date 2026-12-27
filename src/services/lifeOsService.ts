import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import type {
  AgentActionLog,
  FocusSession,
  GoalHorizon,
  GoalMilestone,
  GoalStatus,
  JournalEntry,
  NoteCategory,
  PendingReason,
  PersonalGoal,
  TaskPriority,
  VaultNote,
} from '../types/workspace';

function toDateOrNull(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// === DAILY JOURNAL ENTRIES (keyed by local YYYY-MM-DD) ===
function mapJournal(id: string, d: DocumentData): JournalEntry {
  return {
    localDate: id,
    userId: String(d.userId ?? ''),
    achieved: String(d.achieved ?? ''),
    pendingSummary: String(d.pendingSummary ?? ''),
    pendingReasons: Array.isArray(d.pendingReasons) ? (d.pendingReasons as PendingReason[]) : [],
    tomorrowFocus: String(d.tomorrowFocus ?? ''),
    aiSummary: typeof d.aiSummary === 'string' ? d.aiSummary : undefined,
    energy: typeof d.energy === 'number' ? d.energy : undefined,
    focus: typeof d.focus === 'number' ? d.focus : undefined,
    sleepQuality: typeof d.sleepQuality === 'string' ? d.sleepQuality : undefined,
    mood: typeof d.mood === 'string' ? d.mood : undefined,
    dayRating: typeof d.dayRating === 'number' ? d.dayRating : undefined,
    stepCompleted: typeof d.stepCompleted === 'number' ? d.stepCompleted : 0,
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

export function subscribeToJournalEntries(
  uid: string,
  onData: (entries: JournalEntry[]) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'journalEntries'),
    where('userId', '==', uid),
    limit(400)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapJournal(d.id, d.data()))
        .sort((a, b) => b.localDate.localeCompare(a.localDate));
      onData(items);
    },
    (err) => console.warn('Journal listener error:', err)
  );
}

export async function saveJournalEntry(
  uid: string,
  entry: Omit<JournalEntry, 'userId' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const payload: Record<string, unknown> = {
    localDate: entry.localDate,
    userId: uid,
    achieved: entry.achieved.slice(0, 3000),
    pendingSummary: entry.pendingSummary.slice(0, 3000),
    pendingReasons: entry.pendingReasons.slice(0, 10),
    tomorrowFocus: entry.tomorrowFocus.slice(0, 3000),
    stepCompleted: Math.max(0, Math.min(3, Math.floor(entry.stepCompleted))),
    updatedAt: serverTimestamp(),
  };
  if (entry.aiSummary !== undefined) payload.aiSummary = entry.aiSummary.slice(0, 2000);
  if (entry.energy !== undefined) payload.energy = entry.energy;
  if (entry.focus !== undefined) payload.focus = entry.focus;
  if (entry.sleepQuality !== undefined) payload.sleepQuality = entry.sleepQuality.slice(0, 40);
  if (entry.mood !== undefined) payload.mood = entry.mood.slice(0, 40);
  if (entry.dayRating !== undefined) payload.dayRating = entry.dayRating;

  await setDoc(doc(db, 'users', uid, 'journalEntries', entry.localDate), payload, { merge: true });
}

// === PERSONAL GOALS ===
function mapGoal(id: string, d: DocumentData): PersonalGoal {
  return {
    goalId: id,
    userId: String(d.userId ?? ''),
    title: String(d.title ?? ''),
    description: String(d.description ?? ''),
    horizon: (['daily', 'weekly', 'monthly', 'yearly', 'long_term'].includes(String(d.horizon))
      ? d.horizon
      : 'monthly') as GoalHorizon,
    category: String(d.category ?? 'Personal'),
    priority: (d.priority === 'High' || d.priority === 'Low' ? d.priority : 'Medium') as TaskPriority,
    startDate: String(d.startDate ?? ''),
    targetDate: String(d.targetDate ?? ''),
    status: (d.status === 'completed' || d.status === 'paused' ? d.status : 'active') as GoalStatus,
    progressPercent: typeof d.progressPercent === 'number' ? d.progressPercent : 0,
    milestones: Array.isArray(d.milestones) ? (d.milestones as GoalMilestone[]) : [],
    notes: String(d.notes ?? ''),
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

export function subscribeToGoals(
  uid: string,
  onData: (goals: PersonalGoal[]) => void
): () => void {
  const q = query(collection(db, 'users', uid, 'goals'), where('userId', '==', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapGoal(d.id, d.data()))
        .sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
      onData(items);
    },
    (err) => console.warn('Goals listener error:', err)
  );
}

export async function createGoal(
  uid: string,
  input: Omit<PersonalGoal, 'goalId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const goalId = makeId('goal');
  await setDoc(doc(db, 'users', uid, 'goals', goalId), {
    goalId,
    userId: uid,
    title: input.title.trim().slice(0, 140),
    description: input.description.trim().slice(0, 1000),
    horizon: input.horizon,
    category: input.category.trim().slice(0, 40) || 'Personal',
    priority: input.priority,
    startDate: input.startDate,
    targetDate: input.targetDate,
    status: input.status,
    progressPercent: Math.max(0, Math.min(100, Math.round(input.progressPercent))),
    milestones: input.milestones.slice(0, 30),
    notes: input.notes.slice(0, 2000),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return goalId;
}

export async function updateGoal(
  uid: string,
  goalId: string,
  updates: Partial<Omit<PersonalGoal, 'goalId' | 'userId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'goals', goalId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteGoal(uid: string, goalId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'goals', goalId));
}

// === FOCUS SESSIONS ===
function mapFocusSession(id: string, d: DocumentData): FocusSession {
  return {
    sessionId: id,
    userId: String(d.userId ?? ''),
    taskId: typeof d.taskId === 'string' ? d.taskId : undefined,
    listId: typeof d.listId === 'string' ? d.listId : undefined,
    taskTitle: String(d.taskTitle ?? 'Focus session'),
    localDate: String(d.localDate ?? ''),
    mode: d.mode === 'break' ? 'break' : 'focus',
    plannedMinutes: typeof d.plannedMinutes === 'number' ? d.plannedMinutes : 25,
    actualMinutes: typeof d.actualMinutes === 'number' ? d.actualMinutes : 0,
    completed: Boolean(d.completed),
    startedAt: String(d.startedAt ?? ''),
    endedAt: String(d.endedAt ?? ''),
  };
}

export function subscribeToFocusSessions(
  uid: string,
  onData: (sessions: FocusSession[]) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'focusSessions'),
    where('userId', '==', uid),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapFocusSession(d.id, d.data()))
        .sort((a, b) => b.endedAt.localeCompare(a.endedAt));
      onData(items);
    },
    (err) => console.warn('Focus sessions listener error:', err)
  );
}

export async function recordFocusSession(
  uid: string,
  input: Omit<FocusSession, 'sessionId' | 'userId'>
): Promise<string> {
  const sessionId = makeId('focus');
  const payload: Record<string, unknown> = {
    sessionId,
    userId: uid,
    taskTitle: input.taskTitle.slice(0, 160),
    localDate: input.localDate,
    mode: input.mode,
    plannedMinutes: input.plannedMinutes,
    actualMinutes: Math.max(1, Math.round(input.actualMinutes)),
    completed: input.completed,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
  };
  if (input.taskId) payload.taskId = input.taskId;
  if (input.listId) payload.listId = input.listId;
  await setDoc(doc(db, 'users', uid, 'focusSessions', sessionId), payload);
  return sessionId;
}

// === KNOWLEDGE VAULT NOTES ===
function mapNote(id: string, d: DocumentData): VaultNote {
  return {
    noteId: id,
    userId: String(d.userId ?? ''),
    title: String(d.title ?? ''),
    content: String(d.content ?? ''),
    category: (['quick', 'idea', 'study', 'project', 'link', 'reference'].includes(String(d.category))
      ? d.category
      : 'quick') as NoteCategory,
    url: typeof d.url === 'string' ? d.url : undefined,
    linkedTaskId: typeof d.linkedTaskId === 'string' ? d.linkedTaskId : undefined,
    linkedGoalId: typeof d.linkedGoalId === 'string' ? d.linkedGoalId : undefined,
    createdAt: toDateOrNull(d.createdAt),
    updatedAt: toDateOrNull(d.updatedAt),
  };
}

export function subscribeToNotes(uid: string, onData: (notes: VaultNote[]) => void): () => void {
  const q = query(collection(db, 'users', uid, 'notes'), where('userId', '==', uid), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapNote(d.id, d.data()))
        .sort((a, b) => (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0));
      onData(items);
    },
    (err) => console.warn('Notes listener error:', err)
  );
}

export async function createVaultNote(
  uid: string,
  input: Omit<VaultNote, 'noteId' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const noteId = makeId('note');
  const payload: Record<string, unknown> = {
    noteId,
    userId: uid,
    title: input.title.trim().slice(0, 140),
    content: input.content.trim().slice(0, 4000),
    category: input.category,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.url) payload.url = input.url.trim().slice(0, 500);
  if (input.linkedTaskId) payload.linkedTaskId = input.linkedTaskId;
  if (input.linkedGoalId) payload.linkedGoalId = input.linkedGoalId;
  await setDoc(doc(db, 'users', uid, 'notes', noteId), payload);
  return noteId;
}

export async function deleteVaultNote(uid: string, noteId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'notes', noteId));
}

// === AI AGENT ACTIVITY LOG ===
export function subscribeToAgentActions(
  uid: string,
  onData: (items: AgentActionLog[]) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'agentActions'),
    where('userId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            actionId: d.id,
            userId: String(data.userId ?? ''),
            toolName: String(data.toolName ?? ''),
            summary: String(data.summary ?? ''),
            status: (data.status === 'failed' || data.status === 'cancelled'
              ? data.status
              : 'executed') as AgentActionLog['status'],
            createdAt: String(data.createdAt ?? ''),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (err) => console.warn('Agent log listener error:', err)
  );
}

export async function logAgentAction(
  uid: string,
  toolName: string,
  summary: string,
  status: AgentActionLog['status']
): Promise<void> {
  const actionId = makeId('act');
  await setDoc(doc(db, 'users', uid, 'agentActions', actionId), {
    actionId,
    userId: uid,
    toolName: toolName.slice(0, 60),
    summary: summary.slice(0, 400),
    status,
    createdAt: new Date().toISOString(),
  });
}
