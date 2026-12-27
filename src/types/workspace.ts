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
export type MotivationStyle =
  | 'hinglish_coach'
  | 'strict_discipline'
  | 'encouraging'
  | 'direct';

export type SubtaskCompletionRule = 'manual' | 'require_subtasks' | 'auto_complete';

export type PendingReason =
  | 'time_unavailable'
  | 'difficult'
  | 'forgot'
  | 'priority_changed'
  | 'waiting'
  | 'postponed'
  | 'other';

export const PENDING_REASON_OPTIONS: Array<{ id: PendingReason; label: string }> = [
  { id: 'time_unavailable', label: 'Time nahi mila' },
  { id: 'difficult', label: 'Task difficult tha' },
  { id: 'priority_changed', label: 'Priority change hui' },
  { id: 'forgot', label: 'Bhool gaya' },
  { id: 'postponed', label: 'Postpone kiya' },
  { id: 'waiting', label: 'Waiting for something' },
  { id: 'other', label: 'Koi other reason' },
];

export type GoalHorizon = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'long_term';
export type GoalStatus = 'active' | 'completed' | 'paused';
export type NoteCategory = 'quick' | 'idea' | 'study' | 'project' | 'link' | 'reference';

export type WorkspaceView =
  | 'home'
  | 'sheet'
  | 'today'
  | 'tomorrow'
  | 'weekly'
  | 'calendar'
  | 'lists'
  | 'inbox'
  | 'goals'
  | 'journal'
  | 'focus'
  | 'journey'
  | 'notes'
  | 'history'
  | 'analytics'
  | 'ai'
  | 'notifications'
  | 'settings'
  | 'profile';

export interface SubtaskItem {
  id: string;
  title: string;
  note?: string;
}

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
  estimatedMinutes?: number;
  subtasks?: SubtaskItem[];
  subtaskRule?: SubtaskCompletionRule;
  goalId?: string;
  isInbox?: boolean;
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
  completedSubtaskIds?: string[];
  pendingReason?: PendingReason;
  pendingReasonNote?: string;
  aiMotivation?: string;
  completionEventId?: string;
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

export interface JournalEntry {
  localDate: string; // YYYY-MM-DD
  userId: string;
  achieved: string;
  pendingSummary: string;
  pendingReasons: PendingReason[];
  tomorrowFocus: string;
  aiSummary?: string;
  energy?: number; // 1-5
  focus?: number; // 1-5
  sleepQuality?: string;
  mood?: string;
  dayRating?: number; // 1-5
  stepCompleted: number; // 0..3
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface PersonalGoal {
  goalId: string;
  userId: string;
  title: string;
  description: string;
  horizon: GoalHorizon;
  category: string;
  priority: TaskPriority;
  startDate: string;
  targetDate: string;
  status: GoalStatus;
  progressPercent: number;
  milestones: GoalMilestone[];
  notes: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface FocusSession {
  sessionId: string;
  userId: string;
  taskId?: string;
  listId?: string;
  taskTitle: string;
  localDate: string; // YYYY-MM-DD
  mode: 'focus' | 'break';
  plannedMinutes: number;
  actualMinutes: number;
  completed: boolean;
  startedAt: string; // ISO string
  endedAt: string; // ISO string
}

export interface VaultNote {
  noteId: string;
  userId: string;
  title: string;
  content: string;
  category: NoteCategory;
  url?: string;
  linkedTaskId?: string;
  linkedGoalId?: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface AgentActionLog {
  actionId: string;
  userId: string;
  toolName: string;
  summary: string;
  status: 'executed' | 'cancelled' | 'failed';
  createdAt: string; // ISO string
}

export interface ProposedAgentAction {
  id: string;
  tool:
    | 'createTask'
    | 'completeTask'
    | 'reopenTask'
    | 'moveTaskToDate'
    | 'addSubtask'
    | 'createTaskList'
    | 'createGoal'
    | 'createNote'
    | 'deleteTask';
  args: Record<string, unknown>;
  requiresConfirmation: boolean;
  summary: string;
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
  journalReminderTime: string; // HH:mm
  dailyCapacityMinutes: number;
  quietHoursEnabled: boolean;
  quietStart: string; // HH:mm
  quietEnd: string; // HH:mm
}

export interface AiPreferences {
  enabled: boolean;
  motivationStyle: MotivationStyle;
  greetingPopupEnabled: boolean;
  completionBoostEnabled: boolean;
  memoryEnabled: boolean;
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
  journalReminderTime: '21:00',
  dailyCapacityMinutes: 480,
  quietHoursEnabled: true,
  quietStart: '22:30',
  quietEnd: '06:00',
};

export const DEFAULT_AI_PREFERENCES: AiPreferences = {
  enabled: true,
  motivationStyle: 'hinglish_coach',
  greetingPopupEnabled: true,
  completionBoostEnabled: true,
  memoryEnabled: true,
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
