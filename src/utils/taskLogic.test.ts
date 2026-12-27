import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToDateString,
  computeTaskStats,
  filterTasksByHistory,
  formatDateDisplay,
  formatTimeDisplay,
  getGreeting,
  getInitials,
  getMonthGrid,
  isTaskOverdue,
  searchAndFilterTasks,
  sortTasks,
  validateEmail,
  validatePassword,
  validateTaskInput,
} from './taskLogic';
import type { TaskItem } from '../types';

function makeTask(overrides: Partial<TaskItem> = {}): TaskItem {
  return {
    id: overrides.id ?? 't1',
    userId: 'u1',
    title: 'Write quarterly report',
    description: 'Draft executive summary',
    date: '2026-12-27',
    time: '09:30',
    priority: 'Medium',
    category: 'Work',
    isCompleted: false,
    isDeleted: false,
    createdAt: new Date('2026-12-26T10:00:00'),
    updatedAt: new Date('2026-12-26T10:00:00'),
    completedAt: null,
    deletedAt: null,
    ...overrides,
  };
}

test('addDaysToDateString handles month and year boundaries locally', () => {
  assert.equal(addDaysToDateString('2026-12-27', 1), '2026-12-28');
  assert.equal(addDaysToDateString('2026-12-31', 1), '2027-01-01');
  assert.equal(addDaysToDateString('2027-01-01', -1), '2026-12-31');
  assert.equal(addDaysToDateString('2026-12-27', -6), '2026-12-21');
});

test('getGreeting returns time-appropriate salutation', () => {
  assert.equal(getGreeting(7), 'Good morning');
  assert.equal(getGreeting(13), 'Good afternoon');
  assert.equal(getGreeting(20), 'Good evening');
  assert.equal(getGreeting(2), 'Good evening');
});

test('formatDateDisplay and formatTimeDisplay obey user preferences', () => {
  assert.equal(formatDateDisplay('2026-12-27', 'MMM d, yyyy', '2026-12-27'), 'Today');
  assert.equal(formatDateDisplay('2026-12-28', 'MMM d, yyyy', '2026-12-27'), 'Tomorrow');
  assert.equal(formatDateDisplay('2026-12-26', 'MMM d, yyyy', '2026-12-27'), 'Yesterday');
  assert.equal(formatDateDisplay('2026-12-25', 'MM/DD/YYYY'), '12/25/2026');
  assert.equal(formatDateDisplay('2026-12-25', 'DD/MM/YYYY'), '25/12/2026');
  assert.equal(formatDateDisplay('2026-12-25', 'YYYY-MM-DD'), '2026-12-25');
  assert.equal(formatTimeDisplay('00:05', '12h'), '12:05 AM');
  assert.equal(formatTimeDisplay('14:45', '12h'), '2:45 PM');
  assert.equal(formatTimeDisplay('14:45', '24h'), '14:45');
  assert.equal(formatTimeDisplay('', '12h'), '');
});

test('computeTaskStats excludes deleted tasks and computes progress percentage', () => {
  const tasks = [
    makeTask({ id: '1', isCompleted: true, date: '2026-12-27' }),
    makeTask({ id: '2', isCompleted: false, date: '2026-12-25' }), // overdue
    makeTask({ id: '3', isCompleted: false, date: '2026-12-28' }), // tomorrow
    makeTask({ id: '4', isDeleted: true, isCompleted: false, date: '2026-12-20' }),
  ];
  const stats = computeTaskStats(tasks, '2026-12-27');
  assert.deepEqual(stats, {
    total: 3,
    completed: 1,
    pending: 2,
    overdue: 1,
    progressPercent: 33,
  });
  assert.equal(isTaskOverdue(tasks[1], '2026-12-27'), true);
  assert.equal(isTaskOverdue(tasks[0], '2026-12-27'), false);
  assert.equal(isTaskOverdue(tasks[3], '2026-12-27'), false);
});

test('filterTasksByHistory supports ranges, custom ranges, and status filters', () => {
  const tasks = [
    makeTask({ id: 'today-done', date: '2026-12-27', isCompleted: true }),
    makeTask({ id: 'yesterday-pend', date: '2026-12-26', isCompleted: false }),
    makeTask({ id: 'week-ago', date: '2026-12-21', isCompleted: false }),
    makeTask({ id: 'month-ago', date: '2026-12-01', isCompleted: true }),
    makeTask({ id: 'old', date: '2026-10-15', isCompleted: false }),
    makeTask({ id: 'deleted', date: '2026-12-27', isDeleted: true }),
  ];

  assert.deepEqual(
    filterTasksByHistory(tasks, 'today', 'all', '2026-12-27').map((t) => t.id),
    ['today-done']
  );
  assert.deepEqual(
    filterTasksByHistory(tasks, 'yesterday', 'pending', '2026-12-27').map((t) => t.id),
    ['yesterday-pend']
  );
  assert.deepEqual(
    filterTasksByHistory(tasks, '7d', 'all', '2026-12-27').map((t) => t.id),
    ['today-done', 'yesterday-pend', 'week-ago']
  );
  assert.deepEqual(
    filterTasksByHistory(tasks, '30d', 'completed', '2026-12-27').map((t) => t.id),
    ['today-done', 'month-ago']
  );
  assert.deepEqual(
    filterTasksByHistory(tasks, 'all', 'overdue', '2026-12-27').map((t) => t.id),
    ['yesterday-pend', 'week-ago', 'old']
  );
  assert.deepEqual(
    filterTasksByHistory(tasks, 'custom', 'all', '2026-12-27', '2026-12-01', '2026-12-22').map((t) => t.id),
    ['week-ago', 'month-ago']
  );
});

test('searchAndFilterTasks and sortTasks order pending items before completed', () => {
  const tasks = [
    makeTask({ id: 'done-early', date: '2026-12-27', isCompleted: true, priority: 'High', title: 'Alpha done' }),
    makeTask({ id: 'pend-low', date: '2026-12-28', time: '10:00', priority: 'Low', category: 'Personal', title: 'Buy milk' }),
    makeTask({ id: 'pend-high', date: '2026-12-27', time: '08:00', priority: 'High', category: 'Work', title: 'Alpha review' }),
  ];

  const searched = searchAndFilterTasks(tasks, { query: 'alpha' });
  assert.equal(searched.length, 2);

  const sortedByDate = sortTasks(tasks, 'date-asc');
  assert.deepEqual(sortedByDate.map((t) => t.id), ['pend-high', 'pend-low', 'done-early']);

  const sortedByPriority = sortTasks(tasks, 'priority');
  assert.deepEqual(sortedByPriority.map((t) => t.id), ['pend-high', 'pend-low', 'done-early']);
});

test('getMonthGrid returns 42 aligned calendar cells', () => {
  const grid = getMonthGrid(2026, 11); // December 2026
  assert.equal(grid.length, 42);
  const inMonth = grid.filter((c) => c.inCurrentMonth);
  assert.equal(inMonth.length, 31);
  assert.equal(inMonth[0].dateStr, '2026-12-01');
  assert.equal(inMonth[30].dateStr, '2026-12-31');
});

test('validators enforce blueprint limits and formats', () => {
  const ok = validateTaskInput({
    title: 'Ship release',
    description: 'Tag and verify',
    date: '2026-12-28',
    time: '16:00',
    priority: 'High',
    category: 'Work',
  });
  assert.equal(ok.valid, true);

  const bad = validateTaskInput({
    title: '   ',
    description: 'a'.repeat(1501),
    date: 'tomorrow',
    time: '25:99',
    priority: 'High',
    category: '',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.description);
  assert.ok(bad.errors.date);
  assert.ok(bad.errors.time);
  assert.ok(bad.errors.category);

  assert.equal(validateEmail('user@example.com'), null);
  assert.ok(validateEmail('invalid-email'));
  assert.ok(validatePassword('123', true));
  assert.equal(validatePassword('123456', true), null);
  assert.equal(getInitials('Mahesh Sharma'), 'MS');
});
