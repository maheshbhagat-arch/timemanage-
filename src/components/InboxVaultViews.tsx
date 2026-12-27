import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  ExternalLink,
  Inbox as InboxIcon,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  NoteCategory,
  PersonalGoal,
  TaskList,
  TaskTemplate,
  VaultNote,
} from '../types/workspace';

interface InboxViewProps {
  inboxTasks: TaskTemplate[];
  lists: TaskList[];
  todayStr: string;
  onQuickCapture: (title: string) => Promise<void>;
  onScheduleTask: (task: TaskTemplate, targetListId: string, targetDate: string) => Promise<void>;
  onDeleteTask: (task: TaskTemplate) => void;
}

export function InboxView({
  inboxTasks,
  lists,
  todayStr,
  onQuickCapture,
  onScheduleTask,
  onDeleteTask,
}: InboxViewProps) {
  const [title, setTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [targetListById, setTargetListById] = useState<Record<string, string>>({});
  const [targetDateById, setTargetDateById] = useState<Record<string, string>>({});

  const activeLists = useMemo(() => lists.filter((l) => !l.isArchived), [lists]);
  const defaultListId = activeLists[0]?.listId || lists[0]?.listId || '';

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setAdding(true);
    try {
      await onQuickCapture(trimmed);
      setTitle('');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Inbox
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Capture unscheduled ideas quickly, then promote each item to a task list and date when ready.
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="flex flex-col sm:flex-row gap-2.5 p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800"
      >
        <input
          type="text"
          aria-label="Capture inbox idea"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={160}
          placeholder="Dump a task, idea, or reminder to organize later..."
          className="flex-1 px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
        />
        <button
          type="submit"
          disabled={adding || !title.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-50 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{adding ? 'Saving...' : 'Capture'}</span>
        </button>
      </form>

      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Unscheduled items
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {inboxTasks.length} waiting
          </span>
        </div>

        {inboxTasks.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <InboxIcon className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Inbox zero
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Nothing waiting to be scheduled. Capture anything on your mind above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {inboxTasks.map((task) => {
              const targetList = targetListById[task.taskId] || defaultListId;
              const targetDate = targetDateById[task.taskId] || todayStr;
              return (
                <div
                  key={task.taskId}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {task.title}
                    </p>
                    {task.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {task.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Target list for ${task.title}`}
                      value={targetList}
                      onChange={(e) =>
                        setTargetListById((prev) => ({ ...prev, [task.taskId]: e.target.value }))
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    >
                      {activeLists.map((l) => (
                        <option key={l.listId} value={l.listId}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      aria-label={`Target date for ${task.title}`}
                      value={targetDate}
                      onChange={(e) =>
                        setTargetDateById((prev) => ({ ...prev, [task.taskId]: e.target.value }))
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => onScheduleTask(task, targetList, targetDate)}
                      disabled={!targetList}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <span>Schedule</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task)}
                      aria-label={`Move "${task.title}" to trash`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/35 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

interface VaultViewProps {
  notes: VaultNote[];
  allTasks: TaskTemplate[];
  goals: PersonalGoal[];
  onCreateNote: (input: Omit<VaultNote, 'noteId' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onDeleteNote: (note: VaultNote) => void;
}

const NOTE_CATEGORIES: Array<{ id: NoteCategory; label: string }> = [
  { id: 'quick', label: 'Quick note' },
  { id: 'idea', label: 'Idea' },
  { id: 'study', label: 'Study' },
  { id: 'project', label: 'Project' },
  { id: 'link', label: 'Bookmark / link' },
  { id: 'reference', label: 'Reference' },
];

export function VaultView({ notes, allTasks, goals, onCreateNote, onDeleteNote }: VaultViewProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<NoteCategory>('quick');
  const [url, setUrl] = useState('');
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [linkedGoalId, setLinkedGoalId] = useState('');
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState<NoteCategory | 'all'>('all');

  const taskMap = useMemo(() => new Map(allTasks.map((t) => [t.taskId, t.title])), [allTasks]);
  const goalMap = useMemo(() => new Map(goals.map((g) => [g.goalId, g.title])), [goals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (filterCat !== 'all' && n.category !== filterCat) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        (n.url && n.url.toLowerCase().includes(q))
      );
    });
  }, [notes, search, filterCat]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() && !content.trim()) return;
    setSaving(true);
    try {
      const safeUrl = url.trim();
      const validatedUrl =
        safeUrl && (safeUrl.startsWith('https://') || safeUrl.startsWith('http://'))
          ? safeUrl
          : undefined;
      await onCreateNote({
        title: title.trim() || 'Untitled note',
        content: content.trim(),
        category,
        url: validatedUrl,
        linkedTaskId: linkedTaskId || undefined,
        linkedGoalId: linkedGoalId || undefined,
      });
      setTitle('');
      setContent('');
      setUrl('');
      setLinkedTaskId('');
      setLinkedGoalId('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Knowledge Vault
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Personal notes, study highlights, and reference links connected directly to your tasks and goals.
        </p>
      </div>

      {/* Add note form */}
      <form
        onSubmit={handleSave}
        className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={140}
            placeholder="Note title..."
            className="md:col-span-2 px-3.5 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
          />
          <select
            aria-label="Note category"
            value={category}
            onChange={(e) => setCategory(e.target.value as NoteCategory)}
            className="px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          >
            {NOTE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={4000}
          placeholder="Write summary, study notes, ideas, or key takeaways..."
          className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 resize-none focus:border-[#2563EB] focus:outline-none"
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Optional link (https://...)"
            className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          />
          <select
            aria-label="Link to task"
            value={linkedTaskId}
            onChange={(e) => setLinkedTaskId(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          >
            <option value="">No linked task</option>
            {allTasks
              .filter((t) => !t.isDeleted)
              .slice(0, 60)
              .map((t) => (
                <option key={t.taskId} value={t.taskId}>
                  Task: {t.title}
                </option>
              ))}
          </select>
          <select
            aria-label="Link to goal"
            value={linkedGoalId}
            onChange={(e) => setLinkedGoalId(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          >
            <option value="">No linked goal</option>
            {goals.map((g) => (
              <option key={g.goalId} value={g.goalId}>
                Goal: {g.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving || (!title.trim() && !content.trim())}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save to vault'}</span>
          </button>
        </div>
      </form>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search vault notes"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes, ideas, or URLs..."
            className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter vault by category"
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value as NoteCategory | 'all')}
          className="px-3 py-2 rounded-xl text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
        >
          <option value="all">All categories</option>
          {NOTE_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {/* Notes grid */}
      {filtered.length === 0 ? (
        <div className="py-14 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-center">
          <BookMarked className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            No vault notes yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Save study references, useful links, or project notes above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((note) => {
            const taskTitle = note.linkedTaskId ? taskMap.get(note.linkedTaskId) : undefined;
            const goalTitle = note.linkedGoalId ? goalMap.get(note.linkedGoalId) : undefined;
            const safeHref =
              note.url && (note.url.startsWith('https://') || note.url.startsWith('http://'))
                ? note.url
                : undefined;

            return (
              <article
                key={note.noteId}
                className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {note.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize mt-0.5">
                      {note.category}
                      {note.updatedAt ? ` · ${note.updatedAt.toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteNote(note)}
                    aria-label={`Delete note "${note.title}"`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/35 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {note.content && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap line-clamp-5">
                    {note.content}
                  </p>
                )}

                <div className="mt-auto pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {safeHref && (
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Open link</span>
                    </a>
                  )}
                  {taskTitle && <span className="truncate">Task: {taskTitle}</span>}
                  {goalTitle && <span className="truncate">Goal: {goalTitle}</span>}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
