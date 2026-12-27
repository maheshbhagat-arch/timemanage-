import type {
  DateFormatOption,
  HistoryRange,
  HistoryStatusFilter,
  TaskInput,
  TaskItem,
  TaskPriority,
  TaskSortOption,
  TimeFormatOption,
} from '../types';

/**
 * Validation limits & regex synchronized verbatim with firebase-blueprint.json
 */
export const BLUEPRINT_LIMITS = {
  UID_MAX: 128,
  NAME_MIN: 1,
  NAME_MAX: 80,
  EMAIL_MAX: 254,
  PHOTO_URL_MAX: 512,
  TITLE_MIN: 1,
  TITLE_MAX: 140,
  DESCRIPTION_MAX: 1500,
  CATEGORY_MIN: 1,
  CATEGORY_MAX: 40,
  DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
  TIME_REGEX: /^$|^([01]\d|2[0-3]):[0-5]\d$/,
  EMAIL_REGEX: /^[^@\s]+@[^@\s]+\.[^@\s]+$/,
} as const;

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Returns local calendar date formatted as YYYY-MM-DD (never UTC shifted).
 */
export function getLocalDateString(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Parses a YYYY-MM-DD string safely into a local midnight Date.
 */
export function parseLocalDate(dateStr: string): Date {
  if (!BLUEPRINT_LIMITS.DATE_REGEX.test(dateStr)) {
    return new Date(NaN);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

/**
 * Adds (or subtracts) calendar days to a YYYY-MM-DD string safely in local time.
 */
export function addDaysToDateString(dateStr: string, days: number): string {
  const dt = parseLocalDate(dateStr);
  if (Number.isNaN(dt.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return getLocalDateString(fallback);
  }
  dt.setDate(dt.getDate() + days);
  return getLocalDateString(dt);
}

export function getGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function formatLongHeaderDate(date: Date = new Date()): string {
  return `${DAY_LONG[date.getDay()]}, ${MONTH_LONG[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function formatDateDisplay(
  dateStr: string,
  format: DateFormatOption = 'MMM d, yyyy',
  todayStr?: string
): string {
  if (!BLUEPRINT_LIMITS.DATE_REGEX.test(dateStr)) return dateStr;
  if (todayStr) {
    if (dateStr === todayStr) return 'Today';
    if (dateStr === addDaysToDateString(todayStr, 1)) return 'Tomorrow';
    if (dateStr === addDaysToDateString(todayStr, -1)) return 'Yesterday';
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  switch (format) {
    case 'MM/DD/YYYY':
      return `${pad2(m)}/${pad2(d)}/${y}`;
    case 'DD/MM/YYYY':
      return `${pad2(d)}/${pad2(m)}/${y}`;
    case 'YYYY-MM-DD':
      return dateStr;
    case 'MMM d, yyyy':
    default:
      return `${MONTH_SHORT[m - 1]} ${d}, ${y}`;
  }
}

export function formatAbsoluteDate(
  dateStr: string,
  format: DateFormatOption = 'MMM d, yyyy'
): string {
  return formatDateDisplay(dateStr, format);
}

export function formatTimeDisplay(timeStr: string, format: TimeFormatOption = '12h'): string {
  if (!timeStr || !BLUEPRINT_LIMITS.TIME_REGEX.test(timeStr)) return '';
  if (format === '24h') return timeStr;
  const [hh, mm] = timeStr.split(':').map(Number);
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${hour12}:${pad2(mm)} ${period}`;
}

export function formatTimestampDisplay(
  date: Date | null,
  dateFormat: DateFormatOption = 'MMM d, yyyy',
  timeFormat: TimeFormatOption = '12h'
): string {
  if (!date || Number.isNaN(date.getTime())) return '—';
  const datePart = formatDateDisplay(getLocalDateString(date), dateFormat);
  const timePart = formatTimeDisplay(`${pad2(date.getHours())}:${pad2(date.getMinutes())}`, timeFormat);
  return `${datePart}, ${timePart}`;
}

export function isTaskOverdue(task: TaskItem, todayStr: string = getLocalDateString()): boolean {
  return !task.isDeleted && !task.isCompleted && task.date < todayStr;
}

export interface TaskStats {
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  progressPercent: number;
}

export function computeTaskStats(tasks: TaskItem[], todayStr: string = getLocalDateString()): TaskStats {
  const active = tasks.filter((t) => !t.isDeleted);
  const total = active.length;
  const completed = active.filter((t) => t.isCompleted).length;
  const pending = total - completed;
  const overdue = active.filter((t) => isTaskOverdue(t, todayStr)).length;
  const progressPercent = total === 0 ? 0 : Math.round((completed / total) * 100);
  return { total, completed, pending, overdue, progressPercent };
}

export function filterTasksByHistory(
  tasks: TaskItem[],
  range: HistoryRange,
  status: HistoryStatusFilter,
  todayStr: string = getLocalDateString(),
  customStart?: string,
  customEnd?: string
): TaskItem[] {
  const yesterdayStr = addDaysToDateString(todayStr, -1);
  const last7Start = addDaysToDateString(todayStr, -6);
  const last30Start = addDaysToDateString(todayStr, -29);

  return tasks.filter((task) => {
    if (task.isDeleted) return false;

    let inRange = true;
    switch (range) {
      case 'today':
        inRange = task.date === todayStr;
        break;
      case 'yesterday':
        inRange = task.date === yesterdayStr;
        break;
      case '7d':
        inRange = task.date >= last7Start && task.date <= todayStr;
        break;
      case '30d':
        inRange = task.date >= last30Start && task.date <= todayStr;
        break;
      case 'custom':
        if (customStart && task.date < customStart) inRange = false;
        if (customEnd && task.date > customEnd) inRange = false;
        break;
      case 'all':
      default:
        inRange = true;
        break;
    }

    if (!inRange) return false;

    switch (status) {
      case 'completed':
        return task.isCompleted;
      case 'pending':
        return !task.isCompleted;
      case 'overdue':
        return isTaskOverdue(task, todayStr);
      case 'all':
      default:
        return true;
    }
  });
}

export function searchAndFilterTasks(
  tasks: TaskItem[],
  options: {
    query?: string;
    priority?: TaskPriority | 'All';
    category?: string | 'All';
    status?: 'all' | 'pending' | 'completed';
  }
): TaskItem[] {
  const q = (options.query ?? '').trim().toLowerCase();
  return tasks.filter((task) => {
    if (task.isDeleted) return false;
    if (options.status === 'pending' && task.isCompleted) return false;
    if (options.status === 'completed' && !task.isCompleted) return false;
    if (options.priority && options.priority !== 'All' && task.priority !== options.priority) {
      return false;
    }
    if (options.category && options.category !== 'All' && task.category !== options.category) {
      return false;
    }
    if (q) {
      const hay = `${task.title} ${task.description} ${task.category} ${task.date}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function sortTasks(tasks: TaskItem[], sortBy: TaskSortOption = 'date-asc'): TaskItem[] {
  return [...tasks].sort((a, b) => {
    // Always keep pending above completed when sorting by date or priority
    if (a.isCompleted !== b.isCompleted) {
      return a.isCompleted ? 1 : -1;
    }
    if (sortBy === 'priority') {
      const diff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (diff !== 0) return diff;
    }
    if (sortBy === 'created-desc') {
      const aMs = a.createdAt ? a.createdAt.getTime() : 0;
      const bMs = b.createdAt ? b.createdAt.getTime() : 0;
      return bMs - aMs;
    }
    if (sortBy === 'date-desc') {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.time || '').localeCompare(a.time || '');
    }
    // date-asc default
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.time && b.time) return a.time.localeCompare(b.time);
    if (a.time) return -1;
    if (b.time) return 1;
    return PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
  });
}

export interface CalendarDayCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
}

/**
 * Generates a fixed 42-cell (6x7) Monday-or-Sunday aligned calendar grid.
 */
export function getMonthGrid(year: number, monthIndex: number): CalendarDayCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startWeekday = firstOfMonth.getDay(); // 0 = Sun
  const startDate = new Date(year, monthIndex, 1 - startWeekday);
  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const dt = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    cells.push({
      dateStr: getLocalDateString(dt),
      dayNumber: dt.getDate(),
      inCurrentMonth: dt.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function getMonthLabel(year: number, monthIndex: number): string {
  return `${MONTH_LONG[monthIndex]} ${year}`;
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'U';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateTaskInput(input: TaskInput): ValidationResult {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const description = input.description.trim();
  const category = input.category.trim();

  if (!title) {
    errors.title = 'Task title is required.';
  } else if (title.length > BLUEPRINT_LIMITS.TITLE_MAX) {
    errors.title = `Title must be ${BLUEPRINT_LIMITS.TITLE_MAX} characters or fewer.`;
  }

  if (description.length > BLUEPRINT_LIMITS.DESCRIPTION_MAX) {
    errors.description = `Description must be ${BLUEPRINT_LIMITS.DESCRIPTION_MAX} characters or fewer.`;
  }

  if (!BLUEPRINT_LIMITS.DATE_REGEX.test(input.date)) {
    errors.date = 'Choose a valid calendar date.';
  }

  if (input.time && !BLUEPRINT_LIMITS.TIME_REGEX.test(input.time)) {
    errors.time = 'Choose a valid time (HH:mm).';
  }

  if (!['Low', 'Medium', 'High'].includes(input.priority)) {
    errors.priority = 'Select Low, Medium, or High priority.';
  }

  if (!category) {
    errors.category = 'Category is required.';
  } else if (category.length > BLUEPRINT_LIMITS.CATEGORY_MAX) {
    errors.category = `Category must be ${BLUEPRINT_LIMITS.CATEGORY_MAX} characters or fewer.`;
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateProfileName(name: string, fieldLabel = 'Display name'): string | null {
  const trimmed = name.trim();
  if (!trimmed) return `${fieldLabel} is required.`;
  if (trimmed.length > BLUEPRINT_LIMITS.NAME_MAX) {
    return `${fieldLabel} must be ${BLUEPRINT_LIMITS.NAME_MAX} characters or fewer.`;
  }
  return null;
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email address is required.';
  if (trimmed.length > BLUEPRINT_LIMITS.EMAIL_MAX || !BLUEPRINT_LIMITS.EMAIL_REGEX.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return null;
}

export function validatePassword(password: string, isSignUp: boolean): string | null {
  if (!password) return 'Password is required.';
  if (isSignUp && password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  return null;
}
