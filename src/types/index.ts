export type TaskPriority = 'Low' | 'Medium' | 'High';

export type DateFormatOption = 'MMM d, yyyy' | 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD';
export type TimeFormatOption = '12h' | '24h';
export type ThemeMode = 'light' | 'dark';

export interface UserPreferences {
  theme: ThemeMode;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoURL?: string;
  preferences: UserPreferences;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface TaskItem {
  id: string;
  userId: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD in user's local timezone
  time: string; // HH:mm or ''
  priority: TaskPriority;
  category: string;
  isCompleted: boolean;
  isDeleted: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
  completedAt: Date | null;
  deletedAt: Date | null;
}

export interface TaskInput {
  title: string;
  description: string;
  date: string;
  time: string;
  priority: TaskPriority;
  category: string;
}

export type NavView =
  | 'dashboard'
  | 'tasks'
  | 'today'
  | 'tomorrow'
  | 'calendar'
  | 'history'
  | 'completed'
  | 'settings'
  | 'profile';

export type HistoryRange = 'all' | 'today' | 'yesterday' | '7d' | '30d' | 'custom';
export type HistoryStatusFilter = 'all' | 'completed' | 'pending' | 'overdue';
export type TaskSortOption = 'date-asc' | 'date-desc' | 'priority' | 'created-desc';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const DEFAULT_CATEGORIES = [
  'Work',
  'Personal',
  'Health',
  'Finance',
  'Learning',
  'Errands',
] as const;

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'light',
  dateFormat: 'MMM d, yyyy',
  timeFormat: '12h',
};
