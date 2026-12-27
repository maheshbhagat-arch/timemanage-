import type {
  DailySheetRow,
  TaskList,
  TaskOccurrence,
  TaskTemplate,
} from '../types/workspace';
import { addDaysToDateString, parseLocalDate } from './taskLogic';

export function getDateInTimezone(date: Date = new Date(), timezone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local clock if timezone string is invalid
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTimeHHmmInTimezone(date: Date = new Date(), timezone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${hh === '24' ? '00' : hh}:${mm}`;
  } catch {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  }
}

export function getWeekday(dateStr: string): number {
  const dt = parseLocalDate(dateStr);
  return Number.isNaN(dt.getTime()) ? 0 : dt.getDay();
}

export function daysBetween(startDateStr: string, targetDateStr: string): number {
  const start = parseLocalDate(startDateStr);
  const target = parseLocalDate(targetDateStr);
  const utcStart = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const utcTarget = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((utcTarget - utcStart) / (24 * 60 * 60 * 1000));
}

export function getDeterministicOccurrenceId(taskId: string, scheduledDate: string): string {
  return `${taskId}_${scheduledDate}`;
}

/**
 * Determines whether a task template is scheduled on a given YYYY-MM-DD date.
 * Independent Sunday rules are applied per task, never globally.
 */
export function isTaskScheduledOnDate(task: TaskTemplate, dateStr: string): boolean {
  if (task.isDeleted || task.isArchived) return false;
  if (dateStr < task.startDate) return false;
  if (task.endDate && dateStr > task.endDate) return false;

  const weekday = getWeekday(dateStr);
  const isSunday = weekday === 0;

  // Enforce Sunday-only rule immediately
  if (task.sundayRule === 'sunday_only') {
    return isSunday;
  }

  // Enforce Sunday holiday rule immediately
  if (isSunday && task.sundayRule === 'holiday') {
    return false;
  }

  // One-time task
  if (task.recurrenceType === 'once') {
    return dateStr === task.startDate;
  }

  // Manual Sunday inclusion check
  if (isSunday && task.sundayRule === 'include') {
    if (task.recurrenceType === 'daily') {
      const diff = daysBetween(task.startDate, dateStr);
      const interval = Math.max(1, Math.floor(task.repeatInterval || 1));
      return diff >= 0 && diff % interval === 0;
    }
    if (task.recurrenceType === 'weekly') {
      const startWeekday = getWeekday(task.startDate);
      const diff = daysBetween(task.startDate, dateStr);
      const intervalWeeks = Math.max(1, Math.floor(task.repeatInterval || 1));
      return diff >= 0 && weekday === startWeekday && Math.floor(diff / 7) % intervalWeeks === 0;
    }
    return true;
  }

  // Standard recurrence modes
  const diff = daysBetween(task.startDate, dateStr);
  if (diff < 0) return false;

  switch (task.recurrenceType) {
    case 'daily': {
      const interval = Math.max(1, Math.floor(task.repeatInterval || 1));
      return diff % interval === 0;
    }
    case 'weekdays':
      return task.selectedWeekdays.includes(weekday);
    case 'weekly': {
      const intervalWeeks = Math.max(1, Math.floor(task.repeatInterval || 1));
      const weekDiff = Math.floor(diff / 7);
      if (weekDiff % intervalWeeks !== 0) return false;
      if (task.selectedWeekdays.length > 0) {
        return task.selectedWeekdays.includes(weekday);
      }
      return weekday === getWeekday(task.startDate);
    }
    case 'custom': {
      const interval = Math.max(1, Math.floor(task.repeatInterval || 1));
      if (task.selectedWeekdays.length > 0) {
        if (!task.selectedWeekdays.includes(weekday)) return false;
      }
      if (isSunday && task.sundayRule === 'manual') {
        return task.selectedWeekdays.includes(0);
      }
      return task.selectedWeekdays.length > 0 ? true : diff % interval === 0;
    }
    default:
      return false;
  }
}

export function describeSchedule(task: TaskTemplate): string {
  if (task.sundayRule === 'sunday_only') return 'Sundays only';
  if (task.recurrenceType === 'once') return `One-time · ${task.startDate}`;
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  if (task.recurrenceType === 'daily') {
    const base =
      task.repeatInterval > 1 ? `Every ${task.repeatInterval} days` : 'Every day';
    if (task.sundayRule === 'holiday') return `${base} · Sun off`;
    return `${base} · incl. Sun`;
  }

  if (task.recurrenceType === 'weekdays' || task.recurrenceType === 'custom') {
    const ordered = [1, 2, 3, 4, 5, 6, 0].filter((d) => {
      if (d === 0 && task.sundayRule === 'holiday') return false;
      if (d === 0 && task.sundayRule === 'include') return true;
      return task.selectedWeekdays.includes(d);
    });
    if (ordered.length === 0) return 'No days selected';
    if (ordered.length === 6 && !ordered.includes(0)) return 'Mon–Sat · Sun off';
    if (ordered.length === 7) return 'Every day';
    return ordered.map((d) => dayNames[d]).join(', ');
  }

  if (task.recurrenceType === 'weekly') {
    const base =
      task.repeatInterval > 1 ? `Every ${task.repeatInterval} weeks` : 'Weekly';
    return task.sundayRule === 'holiday' ? `${base} · Sun off` : base;
  }

  return 'Custom';
}

/**
 * Joins scheduled task templates for `dateStr` with their date-specific occurrences.
 * Also preserves any historical occurrence whose task was later archived or rescheduled,
 * guaranteeing past completion history is never silently erased.
 */
export function buildDailySheetRows(
  tasks: TaskTemplate[],
  occurrences: TaskOccurrence[],
  dateStr: string,
  todayStr: string
): DailySheetRow[] {
  const occByTaskId = new Map<string, TaskOccurrence>();
  for (const occ of occurrences) {
    if (occ.scheduledDate === dateStr) {
      occByTaskId.set(occ.taskId, occ);
    }
  }

  const rows: DailySheetRow[] = [];
  const includedTaskIds = new Set<string>();

  for (const task of tasks) {
    if (task.isDeleted) continue;
    const occ = occByTaskId.get(task.taskId) ?? null;
    const scheduled = isTaskScheduledOnDate(task, dateStr);
    if (!scheduled && !occ) continue;

    includedTaskIds.add(task.taskId);
    const status = occ?.status ?? 'pending';
    rows.push({
      task,
      occurrence: occ,
      scheduledDate: dateStr,
      status,
      isOverdue: dateStr < todayStr && status === 'pending',
      isHistoricalOrphan: !scheduled && Boolean(occ),
    });
  }

  // Include occurrences for archived/deleted tasks so history remains accurate
  for (const occ of occByTaskId.values()) {
    if (includedTaskIds.has(occ.taskId)) continue;
    const task = tasks.find((t) => t.taskId === occ.taskId);
    if (!task) continue;
    rows.push({
      task,
      occurrence: occ,
      scheduledDate: dateStr,
      status: occ.status,
      isOverdue: dateStr < todayStr && occ.status === 'pending',
      isHistoricalOrphan: true,
    });
  }

  return rows.sort((a, b) => a.task.sortOrder - b.task.sortOrder);
}

export interface DayProgressStats {
  total: number;
  completed: number;
  pending: number;
  skipped: number;
  overdue: number;
  completionPercent: number;
}

export function computeDayStats(rows: DailySheetRow[]): DayProgressStats {
  const total = rows.length;
  let completed = 0;
  let pending = 0;
  let skipped = 0;
  let overdue = 0;

  for (const row of rows) {
    if (row.status === 'completed') completed += 1;
    else if (row.status === 'skipped') skipped += 1;
    else {
      pending += 1;
      if (row.isOverdue) overdue += 1;
    }
  }

  const effectiveTotal = total - skipped;
  const completionPercent =
    effectiveTotal <= 0
      ? total > 0 && skipped === total
        ? 100
        : 0
      : Math.round((completed / effectiveTotal) * 100);

  return { total, completed, pending, skipped, overdue, completionPercent };
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  total: number;
  completed: number;
  pending: number;
  skipped: number;
  completionPercent: number;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeRangeSeries(
  tasks: TaskTemplate[],
  occurrences: TaskOccurrence[],
  startDate: string,
  endDate: string,
  todayStr: string
): DailySeriesPoint[] {
  const points: DailySeriesPoint[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 180) {
    const rows = buildDailySheetRows(tasks, occurrences, cursor, todayStr);
    const stats = computeDayStats(rows);
    const [, m, d] = cursor.split('-').map(Number);
    points.push({
      date: cursor,
      label: `${SHORT_MONTHS[m - 1]} ${d}`,
      total: stats.total,
      completed: stats.completed,
      pending: stats.pending,
      skipped: stats.skipped,
      completionPercent: stats.completionPercent,
    });
    cursor = addDaysToDateString(cursor, 1);
    guard += 1;
  }
  return points;
}

export interface MissedTaskInsight {
  task: TaskTemplate;
  scheduledCount: number;
  completedCount: number;
  missedCount: number;
  skippedCount: number;
  missRate: number;
}

export function findFrequentlyMissedTasks(
  tasks: TaskTemplate[],
  occurrences: TaskOccurrence[],
  todayStr: string,
  lookbackDays = 14
): MissedTaskInsight[] {
  const startDate = addDaysToDateString(todayStr, -lookbackDays);
  const insights: MissedTaskInsight[] = [];

  for (const task of tasks) {
    if (task.isDeleted || task.isArchived) continue;
    let scheduledCount = 0;
    let completedCount = 0;
    let missedCount = 0;
    let skippedCount = 0;

    let cursor = startDate;
    while (cursor < todayStr) {
      if (isTaskScheduledOnDate(task, cursor)) {
        scheduledCount += 1;
        const occ = occurrences.find(
          (o) => o.taskId === task.taskId && o.scheduledDate === cursor
        );
        if (occ?.status === 'completed') completedCount += 1;
        else if (occ?.status === 'skipped') skippedCount += 1;
        else missedCount += 1;
      }
      cursor = addDaysToDateString(cursor, 1);
    }

    if (scheduledCount > 0 && (missedCount > 0 || skippedCount > 0)) {
      insights.push({
        task,
        scheduledCount,
        completedCount,
        missedCount,
        skippedCount,
        missRate: Math.round((missedCount / scheduledCount) * 100),
      });
    }
  }

  return insights.sort((a, b) => b.missedCount - a.missedCount || b.missRate - a.missRate);
}

export function isWithinQuietHours(nowHHmm: string, quietStart: string, quietEnd: string): boolean {
  if (!quietStart || !quietEnd || quietStart === quietEnd) return false;
  if (quietStart < quietEnd) {
    return nowHHmm >= quietStart && nowHHmm < quietEnd;
  }
  // Overnight quiet window, e.g. 22:30 -> 06:00
  return nowHHmm >= quietStart || nowHHmm < quietEnd;
}

/**
 * Serializes real Firestore records into a concise, read-only snapshot for NVIDIA Nemotron 3 Ultra.
 */
export function buildAiContextSnapshot(
  lists: TaskList[],
  allTasks: TaskTemplate[],
  allOccurrences: TaskOccurrence[],
  todayStr: string,
  timezone: string
): string {
  const yesterdayStr = addDaysToDateString(todayStr, -1);
  const weekStartStr = addDaysToDateString(todayStr, -6);
  const listMap = new Map(lists.map((l) => [l.listId, l.name]));

  const todayRows = buildDailySheetRows(allTasks, allOccurrences, todayStr, todayStr);
  const yesterdayRows = buildDailySheetRows(allTasks, allOccurrences, yesterdayStr, todayStr);
  const todayStats = computeDayStats(todayRows);
  const yesterdayStats = computeDayStats(yesterdayRows);
  const weekSeries = computeRangeSeries(allTasks, allOccurrences, weekStartStr, todayStr, todayStr);
  const missed = findFrequentlyMissedTasks(allTasks, allOccurrences, todayStr, 14).slice(0, 5);

  const lines: string[] = [
    `Date today: ${todayStr} (Timezone: ${timezone})`,
    `Active lists: ${lists.filter((l) => !l.isArchived).map((l) => l.name).join(', ') || 'None'}`,
    `Today summary: ${todayStats.completed}/${todayStats.total} completed, ${todayStats.pending} pending, ${todayStats.skipped} skipped (${todayStats.completionPercent}%).`,
    `Yesterday (${yesterdayStr}) summary: ${yesterdayStats.completed}/${yesterdayStats.total} completed (${yesterdayStats.completionPercent}%).`,
    '',
    'TODAY TASKS:',
  ];

  if (todayRows.length === 0) {
    lines.push('- No tasks scheduled today.');
  } else {
    for (const row of todayRows.slice(0, 35)) {
      const listName = listMap.get(row.task.listId) || 'List';
      lines.push(
        `- [${row.status.toUpperCase()}] ${row.task.title} | List: ${listName} | Priority: ${row.task.priority} | Time: ${row.task.reminderTime || 'unscheduled'} | Schedule: ${describeSchedule(row.task)}`
      );
    }
  }

  lines.push('', 'LAST 7 DAYS TREND:');
  for (const pt of weekSeries) {
    lines.push(`- ${pt.date}: ${pt.completed}/${pt.total} done, ${pt.skipped} skipped (${pt.completionPercent}%)`);
  }

  if (missed.length > 0) {
    lines.push('', 'FREQUENTLY MISSED (LAST 14 DAYS):');
    for (const item of missed) {
      lines.push(
        `- ${item.task.title}: missed ${item.missedCount}/${item.scheduledCount} times (${item.missRate}% miss rate)`
      );
    }
  }

  return lines.join('\n');
}
