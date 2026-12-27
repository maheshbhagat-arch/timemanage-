import { useState } from 'react';
import { Archive, Copy, Plus, SlidersHorizontal, Table2, Trash2 } from 'lucide-react';
import type { TaskList, TaskOccurrence, TaskTemplate } from '../types/workspace';
import { buildDailySheetRows, computeDayStats } from '../utils/recurrenceEngine';
import { ListProgressWidget } from './ListProgressWidget';

interface AllListsViewProps {
  lists: TaskList[];
  tasksByList: Record<string, TaskTemplate[]>;
  occurrencesByList: Record<string, TaskOccurrence[]>;
  todayStr: string;
  onCreateList: (name: string, description: string) => Promise<void>;
  onOpenList: (listId: string) => void;
  onOpenListSettings: (list: TaskList) => void;
  onDuplicateList: (list: TaskList) => Promise<void>;
  onArchiveList: (list: TaskList) => Promise<void>;
  onDeleteList: (list: TaskList) => void;
}

export function AllListsView({
  lists,
  tasksByList,
  occurrencesByList,
  todayStr,
  onCreateList,
  onOpenList,
  onOpenListSettings,
  onDuplicateList,
  onArchiveList,
  onDeleteList,
}: AllListsViewProps) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const visibleLists = lists.filter((l) => (showArchived ? l.isArchived : !l.isArchived));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await onCreateList(name.trim(), desc.trim());
      setName('');
      setDesc('');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            All Task Lists
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Each list has its own tasks, Sunday rules, display settings, and live progress graph.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowArchived((p) => !p)}
          className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer self-start sm:self-auto"
        >
          {showArchived ? 'Show active lists' : 'Show archived'}
        </button>
      </div>

      {/* Quick create list bar */}
      {!showArchived && (
        <form
          onSubmit={handleCreate}
          className="flex flex-col sm:flex-row gap-2.5 p-4 rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800"
        >
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="New list name (e.g., Study Schedule, Fitness Routine)"
            className="flex-1 px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          />
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            maxLength={240}
            placeholder="Short description (optional)"
            className="flex-1 px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={creating || !name.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {creating ? 'Creating...' : 'Create list'}
          </button>
        </form>
      )}

      {/* List cards with individual live graphs */}
      {visibleLists.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#111827] border border-dashed border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
          {showArchived ? 'No archived lists.' : 'Create your first list above to start tracking.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {visibleLists.map((list) => {
            const listTasks = tasksByList[list.listId] ?? [];
            const listOccs = occurrencesByList[list.listId] ?? [];
            const todayRows = buildDailySheetRows(listTasks, listOccs, todayStr, todayStr);
            const stats = computeDayStats(todayRows);

            return (
              <div key={list.listId} className="flex flex-col gap-2">
                <ListProgressWidget
                  title={list.name}
                  subtitle={`${listTasks.filter((t) => !t.isDeleted && !t.isArchived).length} tasks · Today`}
                  stats={stats}
                  graphStyle={list.displaySettings.graphStyle}
                  colorTheme={list.displaySettings.colorTheme}
                  showPercent={list.displaySettings.showCompletionPercent}
                />
                <div className="flex items-center justify-between gap-1 px-1">
                  <button
                    type="button"
                    onClick={() => onOpenList(list.listId)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 text-[#1D4ED8] dark:text-[#93C5FD] cursor-pointer"
                  >
                    <Table2 className="w-3.5 h-3.5" /> Open sheet
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenListSettings(list)}
                      aria-label={`Settings for ${list.name}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateList(list)}
                      aria-label={`Duplicate ${list.name}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onArchiveList(list)}
                      aria-label={list.isArchived ? `Unarchive ${list.name}` : `Archive ${list.name}`}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                    {lists.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteList(list)}
                        aria-label={`Delete ${list.name}`}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
