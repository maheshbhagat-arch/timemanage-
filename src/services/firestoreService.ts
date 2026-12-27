import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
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
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DEFAULT_PREFERENCES,
  type TaskInput,
  type TaskItem,
  type UserPreferences,
  type UserProfile,
} from '../types';
import { BLUEPRINT_LIMITS, validateTaskInput } from '../utils/taskLogic';

function toDateOrNull(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function mapUserDoc(uid: string, data: DocumentData): UserProfile {
  const prefs = (data.preferences ?? {}) as Partial<UserPreferences>;
  return {
    uid,
    name: typeof data.name === 'string' ? data.name : 'User',
    email: typeof data.email === 'string' ? data.email : '',
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : undefined,
    preferences: {
      theme: prefs.theme === 'dark' ? 'dark' : 'light',
      dateFormat:
        prefs.dateFormat === 'MM/DD/YYYY' ||
        prefs.dateFormat === 'DD/MM/YYYY' ||
        prefs.dateFormat === 'YYYY-MM-DD' ||
        prefs.dateFormat === 'MMM d, yyyy'
          ? prefs.dateFormat
          : DEFAULT_PREFERENCES.dateFormat,
      timeFormat: prefs.timeFormat === '24h' ? '24h' : '12h',
    },
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
  };
}

function mapTaskDoc(id: string, data: DocumentData): TaskItem {
  return {
    id,
    userId: String(data.userId ?? ''),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    date: String(data.date ?? ''),
    time: String(data.time ?? ''),
    priority:
      data.priority === 'High' || data.priority === 'Low' || data.priority === 'Medium'
        ? data.priority
        : 'Medium',
    category: String(data.category ?? 'Personal'),
    isCompleted: Boolean(data.isCompleted),
    isDeleted: Boolean(data.isDeleted),
    createdAt: toDateOrNull(data.createdAt),
    updatedAt: toDateOrNull(data.updatedAt),
    completedAt: toDateOrNull(data.completedAt),
    deletedAt: toDateOrNull(data.deletedAt),
  };
}

export async function ensureUserProfile(
  user: User,
  explicitName?: string,
  initialTheme?: 'light' | 'dark'
): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingProfile = mapUserDoc(user.uid, snap.data());
      if (explicitName && explicitName.trim() && existingProfile.name !== explicitName.trim()) {
        const cleanName = explicitName.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX);
        await updateDoc(ref, {
          name: cleanName,
          updatedAt: serverTimestamp(),
        });
        return { ...existingProfile, name: cleanName };
      }
      return existingProfile;
    }

    const fallbackName =
      explicitName?.trim() ||
      user.displayName?.trim() ||
      user.email?.split('@')[0] ||
      'User';
    const cleanName = fallbackName.slice(0, BLUEPRINT_LIMITS.NAME_MAX);
    const cleanEmail = (user.email || '').trim().slice(0, BLUEPRINT_LIMITS.EMAIL_MAX);
    const preferences: UserPreferences = {
      ...DEFAULT_PREFERENCES,
      theme: initialTheme ?? DEFAULT_PREFERENCES.theme,
    };

    const payload: Record<string, unknown> = {
      uid: user.uid,
      name: cleanName,
      email: cleanEmail,
      preferences,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (user.photoURL && user.photoURL.length <= BLUEPRINT_LIMITS.PHOTO_URL_MAX) {
      payload.photoURL = user.photoURL;
    }

    await setDoc(ref, payload);
    return {
      uid: user.uid,
      name: cleanName,
      email: cleanEmail,
      photoURL: typeof payload.photoURL === 'string' ? payload.photoURL : undefined,
      preferences,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileRecord(
  uid: string,
  updates: { name?: string; preferences?: UserPreferences }
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (typeof updates.name === 'string') {
    const cleanName = updates.name.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX);
    if (!cleanName) throw new Error('Display name cannot be empty.');
    payload.name = cleanName;
  }

  if (updates.preferences) {
    payload.preferences = {
      theme: updates.preferences.theme,
      dateFormat: updates.preferences.dateFormat,
      timeFormat: updates.preferences.timeFormat,
    };
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToUserTasks(
  uid: string,
  onData: (tasks: TaskItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `users/${uid}/tasks`;
  const q = query(
    collection(db, 'users', uid, 'tasks'),
    where('userId', '==', uid),
    limit(500)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapTaskDoc(d.id, d.data()));
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error(String(error)));
      }
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Error logged and forwarded via onError callback
      }
    }
  );
}

export async function createTaskRecord(uid: string, input: TaskInput): Promise<string> {
  const validation = validateTaskInput(input);
  if (!validation.valid) {
    const firstErr = Object.values(validation.errors)[0];
    throw new Error(firstErr || 'Please check the task details.');
  }

  const path = `users/${uid}/tasks`;
  try {
    const docRef = await addDoc(collection(db, 'users', uid, 'tasks'), {
      userId: uid,
      title: input.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
      description: input.description.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
      date: input.date,
      time: input.time || '',
      priority: input.priority,
      category: input.category.trim().slice(0, BLUEPRINT_LIMITS.CATEGORY_MAX),
      isCompleted: false,
      isDeleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      completedAt: null,
      deletedAt: null,
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTaskRecord(
  uid: string,
  taskId: string,
  input: TaskInput
): Promise<void> {
  const validation = validateTaskInput(input);
  if (!validation.valid) {
    const firstErr = Object.values(validation.errors)[0];
    throw new Error(firstErr || 'Please check the task details.');
  }

  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      title: input.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
      description: input.description.trim().slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
      date: input.date,
      time: input.time || '',
      priority: input.priority,
      category: input.category.trim().slice(0, BLUEPRINT_LIMITS.CATEGORY_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rescheduleTaskRecord(
  uid: string,
  taskId: string,
  date: string,
  time: string
): Promise<void> {
  if (!BLUEPRINT_LIMITS.DATE_REGEX.test(date)) {
    throw new Error('Choose a valid calendar date.');
  }
  if (time && !BLUEPRINT_LIMITS.TIME_REGEX.test(time)) {
    throw new Error('Choose a valid time.');
  }

  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      date,
      time: time || '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTaskCompletionRecord(
  uid: string,
  taskId: string,
  nextCompleted: boolean
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      isCompleted: nextCompleted,
      completedAt: nextCompleted ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteTaskRecord(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      isDeleted: true,
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreTaskRecord(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      isDeleted: false,
      deletedAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function permanentlyDeleteTaskRecord(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
