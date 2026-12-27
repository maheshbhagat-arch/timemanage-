export type TaskPriority = 'Low' | 'Medium' | 'High';
export type RecurrenceType = 'once' | 'daily' | 'weekdays' | 'weekly' | 'custom';
export type SundayRule = 'holiday' | 'include' | 'sunday_only' | 'manual';
export type CheckboxStyle = 'square' | 'circle' | 'minimal' | 'toggle';
export type CheckboxStyleOverride = 'inherit' | CheckboxStyle;
export type OccurrenceStatus = 'pending' | 'completed' | 'skipped';
export type RowSpacing = 'compact' | 'comfortable' | 'spacious';
export type FontSizeOption = 'sm' | 'base' | 'lg';
export type TableDensity = 'dense' | 'normal' | 'relaxed';
export type TableLayout = 'grid' | 'clean' | 'striped';
export type GraphStyle = 'donut' | 'bar' | 'ring';
export type ColorTheme = 'blue' | 'slate' | 'emerald' | 'indigo' | 'teal';
export type MotivationStyle = 'hinglish_coach' | 'encouraging' | 'direct';

export type WorkspaceView =
  | 'home'
  | 'sheet'
  | 'today'
  | 'tomorrow'
  | 'calendar'
  | 'lists'
  | 'history'
  | 'analytics'
  | 'ai'
  | 'notifications'
  | 'settings'
  | 'profile';

export interface ListDisplaySettings {
  showSerialNumber: boolean;
  checkboxStyle: CheckboxStyle;
  showPriority: boolean;
  showTime: boolean;
  rowSpacing: RowSpacing;
  fontSize: FontSizeOption;
  tableDensity: TableDensity;
  tableLayout: TableLayout;
  showCompletionPercent: boolean;
  graphStyle: GraphStyle;
  colorTheme: ColorTheme;
}

export interface TaskList {
  listId: string;
  userId: string;
  name: string;
  description: string;
  icon: string;
  sortOrder: number;
  isArchived: boolean;
  displaySettings: ListDisplaySettings;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface TaskTemplate {
  taskId: string;
  listId: string;
  userId: string;
  title: string;
  description: string;
  notes: string;
  priority: TaskPriority;
  category: string;
  color: string;
  checkboxStyleOverride: CheckboxStyleOverride;
  recurrenceType: RecurrenceType;
  selectedWeekdays: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  sundayRule: SundayRule;
  repeatInterval: number; // days (for custom/daily) or weeks (for weekly)
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD or ''
  reminderTime: string; // HH:mm or ''
  notificationEnabled: boolean;
  reminderLeadMinutes: number;
  sortOrder: number;
  isArchived: boolean;
  isDeleted: boolean;
  deletedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface TaskOccurrence {
  occurrenceId: string; // deterministic: {taskId}_{YYYY-MM-DD}
  taskId: string;
  listId: string;
  userId: string;
  scheduledDate: string; // YYYY-MM-DD
  status: OccurrenceStatus;
  completedAt: Date | null;
  completionNote: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface DailySheetRow {
  task: TaskTemplate;
  occurrence: TaskOccurrence | null;
  scheduledDate: string;
  status: OccurrenceStatus;
  isOverdue: boolean;
  isHistoricalOrphan: boolean;
}

export interface NotificationEntry {
  notificationId: string;
  userId: string;
  taskId?: string;
  listId?: string;
  title: string;
  body: string;
  type: 'morning' | 'task' | 'evening' | 'snooze' | 'system';
  scheduledDate: string;
  isRead: boolean;
  snoozedUntil?: string;
  createdAt: Date | null;
}

export interface ReminderSettings {
  enabled: boolean;
  timezone: string;
  morningEnabled: boolean;
  morningTime: string; // HH:mm
  eveningEnabled: boolean;
  eveningTime: string; // HH:mm
  quietHoursEnabled: boolean;
  quietStart: string; // HH:mm
  quietEnd: string; // HH:mm
}

export interface AiPreferences {
  enabled: boolean;
  motivationStyle: MotivationStyle;
}

export interface AiDailyCache {
  date: string;
  greeting: string;
  model: string;
  updatedAt: string;
}

export const DEFAULT_DISPLAY_SETTINGS: ListDisplaySettings = {
  showSerialNumber: true,
  checkboxStyle: 'square',
  showPriority: true,
  showTime: true,
  rowSpacing: 'comfortable',
  fontSize: 'base',
  tableDensity: 'normal',
  tableLayout: 'grid',
  showCompletionPercent: true,
  graphStyle: 'donut',
  colorTheme: 'blue',
};

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: true,
  timezone: 'Asia/Kolkata',
  morningEnabled: true,
  morningTime: '07:00',
  eveningEnabled: true,
  eveningTime: '21:00',
  quietHoursEnabled: true,
  quietStart: '22:30',
  quietEnd: '06:00',
};

export const DEFAULT_AI_PREFERENCES: AiPreferences = {
  enabled: true,
  motivationStyle: 'hinglish_coach',
};

export const TASK_COLOR_OPTIONS = [
  { id: 'blue', hex: '#2563EB', label: 'Blue' },
  { id: 'emerald', hex: '#059669', label: 'Emerald' },
  { id: 'indigo', hex: '#4F46E5', label: 'Indigo' },
  { id: 'amber', hex: '#D97706', label: 'Amber' },
  { id: 'rose', hex: '#E11D48', label: 'Rose' },
  { id: 'teal', hex: '#0D9488', label: 'Teal' },
  { id: 'slate', hex: '#475569', label: 'Slate' },
] as const;

export const WEEKDAY_LABELS = [
  { value: 1, short: 'Mon', long: 'Monday' },
  { value: 2, short: 'Tue', long: 'Tuesday' },
  { value: 3, short: 'Wed', long: 'Wednesday' },
  { value: 4, short: 'Thu', long: 'Thursday' },
  { value: 5, short: 'Fri', long: 'Friday' },
  { value: 6, short: 'Sat', long: 'Saturday' },
  { value: 0, short: 'Sun', long: 'Sunday' },
] as const;
