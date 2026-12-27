import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailySheetRows,
  computeDayStats,
  computeRangeSeries,
  describeSchedule,
  findFrequentlyMissedTasks,
  getDeterministicOccurrenceId,
  isTaskScheduledOnDate,
  isWithinQuietHours,
} from './recurrenceEngine';
import type { TaskOccurrence, TaskTemplate } from '../types/workspace';

function makeTemplate(overrides: Partial<TaskTemplate> = {}): TaskTemplate {
  return {
    taskId: overrides.taskId ?? 't1',
    listId: 'list1',
    userId: 'u1',
    title: 'Morning Study',
    description: '',
    notes: '',
    priority: 'High',
    category: 'Study',
    color: 'blue',
    checkboxStyleOverride: 'inherit',
    recurrenceType: 'daily',
    selectedWeekdays: [1, 2, 3, 4, 5, 6],
    sundayRule: 'holiday',
    repeatInterval: 1,
    startDate: '2026-12-21', // Monday
    endDate: '',
    reminderTime: '07:00',
    notificationEnabled: true,
    reminderLeadMinutes: 10,
    sortOrder: 0,
    isArchived: false,
    isDeleted: false,
    deletedAt: null,
    createdAt: new Date('2026-12-21T00:00:00Z'),
    updatedAt: new Date('2026-12-21T00:00:00Z'),
    ...overrides,
  };
}

function makeOccurrence(
  taskId: string,
  scheduledDate: string,
  status: 'pending' | 'completed' | 'skipped'
): TaskOccurrence {
  return {
    occurrenceId: getDeterministicOccurrenceId(taskId, scheduledDate),
    taskId,
    listId: 'list1',
    userId: 'u1',
    scheduledDate,
    status,
    completedAt: status === 'completed' ? new Date() : null,
    completionNote: '',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

test('TEST 1–3: independent Sunday rules (Mon-Sat vs Sunday-only)', () => {
  // 2026-12-27 is Sunday, 2026-12-28 is Monday
  const morningStudy = makeTemplate({
    taskId: 'study',
    title: 'Morning Study',
    recurrenceType: 'daily',
    sundayRule: 'holiday',
  });
  const sundayReview = makeTemplate({
    taskId: 'sun-review',
    title: 'Weekly Review',
    recurrenceType: 'weekly',
    sundayRule: 'sunday_only',
  });

  // Sunday Dec 27, 2026
  assert.equal(isTaskScheduledOnDate(morningStudy, '2026-12-27'), false);
  assert.equal(isTaskScheduledOnDate(sundayReview, '2026-12-27'), true);

  // Monday Dec 28, 2026
  assert.equal(isTaskScheduledOnDate(morningStudy, '2026-12-28'), true);
  assert.equal(isTaskScheduledOnDate(sundayReview, '2026-12-28'), false);

  assert.equal(describeSchedule(morningStudy), 'Every day · Sun off');
  assert.equal(describeSchedule(sundayReview), 'Sundays only');
});

test('TEST 4–5: completing today never marks tomorrow complete', () => {
  const study = makeTemplate({ taskId: 'study', recurrenceType: 'daily', sundayRule: 'include' });
  const occToday = makeOccurrence('study', '2026-12-27', 'completed');

  const dec27Rows = buildDailySheetRows([study], [occToday], '2026-12-27', '2026-12-27');
  const dec28Rows = buildDailySheetRows([study], [occToday], '2026-12-28', '2026-12-27');

  assert.equal(dec27Rows[0].status, 'completed');
  assert.equal(dec28Rows[0].status, 'pending');
  assert.equal(getDeterministicOccurrenceId('study', '2026-12-27'), 'study_2026-12-27');
  assert.equal(getDeterministicOccurrenceId('study', '2026-12-28'), 'study_2026-12-28');
});

test('TEST 7 & 9: historical occurrences persist even when template is archived or edited', () => {
  const archivedTask = makeTemplate({
    taskId: 'math',
    title: 'Mathematics',
    isArchived: true,
    startDate: '2026-12-20',
  });
  const oldOcc = makeOccurrence('math', '2026-12-25', 'completed');

  const dec25Rows = buildDailySheetRows([archivedTask], [oldOcc], '2026-12-25', '2026-12-27');
  const dec27Rows = buildDailySheetRows([archivedTask], [oldOcc], '2026-12-27', '2026-12-27');

  assert.equal(dec25Rows.length, 1);
  assert.equal(dec25Rows[0].status, 'completed');
  assert.equal(dec25Rows[0].isHistoricalOrphan, true);
  assert.equal(dec27Rows.length, 0);
});

test('computeDayStats and computeRangeSeries compute exact skipped-adjusted progress', () => {
  const t1 = makeTemplate({ taskId: 't1', sundayRule: 'include', sortOrder: 0 });
  const t2 = makeTemplate({ taskId: 't2', sundayRule: 'include', sortOrder: 1 });
  const t3 = makeTemplate({ taskId: 't3', sundayRule: 'include', sortOrder: 2 });
  const occs = [
    makeOccurrence('t1', '2026-12-27', 'completed'),
    makeOccurrence('t2', '2026-12-27', 'skipped'),
  ];

  const rows = buildDailySheetRows([t1, t2, t3], occs, '2026-12-27', '2026-12-27');
  const stats = computeDayStats(rows);
  assert.equal(stats.total, 3);
  assert.equal(stats.completed, 1);
  assert.equal(stats.pending, 1);
  assert.equal(stats.skipped, 1);
  assert.equal(stats.completionPercent, 50); // 1 of 2 non-skipped

  const series = computeRangeSeries([t1, t2, t3], occs, '2026-12-26', '2026-12-27', '2026-12-27');
  assert.equal(series.length, 2);
  assert.equal(series[1].completed, 1);
});

test('findFrequentlyMissedTasks identifies recurring incomplete tasks accurately', () => {
  const habit = makeTemplate({
    taskId: 'exercise',
    title: 'Exercise',
    startDate: '2026-12-24',
    sundayRule: 'include',
  });
  const occs = [makeOccurrence('exercise', '2026-12-24', 'completed')];
  const insights = findFrequentlyMissedTasks([habit], occs, '2026-12-27', 5);
  assert.equal(insights.length, 1);
  assert.equal(insights[0].scheduledCount, 3); // Dec 24, 25, 26
  assert.equal(insights[0].completedCount, 1);
  assert.equal(insights[0].missedCount, 2);
  assert.equal(insights[0].missRate, 67);
});

test('isWithinQuietHours handles overnight windows accurately', () => {
  assert.equal(isWithinQuietHours('23:00', '22:30', '06:00'), true);
  assert.equal(isWithinQuietHours('05:30', '22:30', '06:00'), true);
  assert.equal(isWithinQuietHours('09:00', '22:30', '06:00'), false);
  assert.equal(isWithinQuietHours('14:00', '13:00', '15:00'), true);
});
