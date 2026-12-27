import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  CheckboxStyle,
  ColorTheme,
  FontSizeOption,
  GraphStyle,
  ListDisplaySettings,
  RowSpacing,
  TableDensity,
  TableLayout,
  TaskList,
} from '../types/workspace';

interface ListSettingsModalProps {
  list: TaskList | null;
  onClose: () => void;
  onSave: (listId: string, name: string, settings: ListDisplaySettings) => Promise<void>;
}

export function ListSettingsModal({ list, onClose, onSave }: ListSettingsModalProps) {
  const [name, setName] = useState('');
  const [ds, setDs] = useState<ListDisplaySettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (list) {
      setName(list.name);
      setDs({ ...list.displaySettings });
    }
  }, [list]);

  if (!list || !ds) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave(list.listId, name.trim(), ds);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="list-settings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 id="list-settings-title" className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              List display settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Presentation only — does not affect individual task schedules.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close list settings"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="ls-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              List name
            </label>
            <input
              id="ls-name"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {[
              { key: 'showSerialNumber' as const, label: 'Show serial number (SN)' },
              { key: 'showPriority' as const, label: 'Show priority' },
              { key: 'showTime' as const, label: 'Show reminder time' },
              { key: 'showCompletionPercent' as const, label: 'Show completion %' },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={ds[item.key]}
                  onChange={(e) => setDs({ ...ds, [item.key]: e.target.checked })}
                  className="accent-[#2563EB] w-4 h-4"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ls-cb" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Checkbox style
              </label>
              <select
                id="ls-cb"
                value={ds.checkboxStyle}
                onChange={(e) => setDs({ ...ds, checkboxStyle: e.target.value as CheckboxStyle })}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="square">Square checkbox</option>
                <option value="circle">Circular checkbox</option>
                <option value="minimal">Minimal tick</option>
                <option value="toggle">Toggle style</option>
              </select>
            </div>

            <div>
              <label htmlFor="ls-graph" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Graph style
              </label>
              <select
                id="ls-graph"
                value={ds.graphStyle}
                onChange={(e) => setDs({ ...ds, graphStyle: e.target.value as GraphStyle })}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="donut">Donut chart</option>
                <option value="ring">Thin ring chart</option>
                <option value="bar">Bar chart</option>
              </select>
            </div>

            <div>
              <label htmlFor="ls-spacing" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Row spacing
              </label>
              <select
                id="ls-spacing"
                value={ds.rowSpacing}
                onChange={(e) => setDs({ ...ds, rowSpacing: e.target.value as RowSpacing })}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="compact">Compact</option>
                <option value="comfortable">Comfortable</option>
                <option value="spacious">Spacious</option>
              </select>
            </div>

            <div>
              <label htmlFor="ls-density" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Table density
              </label>
              <select
                id="ls-density"
                value={ds.tableDensity}
                onChange={(e) => setDs({ ...ds, tableDensity: e.target.value as TableDensity })}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="dense">Dense</option>
                <option value="normal">Normal</option>
                <option value="relaxed">Relaxed</option>
              </select>
            </div>

            <div>
              <label htmlFor="ls-layout" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Table layout
              </label>
              <select
                id="ls-layout"
                value={ds.tableLayout}
                onChange={(e) => setDs({ ...ds, tableLayout: e.target.value as TableLayout })}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="grid">Spreadsheet grid</option>
                <option value="striped">Zebra striped</option>
                <option value="clean">Minimal lines</option>
              </select>
            </div>

            <div>
              <label htmlFor="ls-font" className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Font size
              </label>
              <select
                id="ls-font"
                value={ds.fontSize}
                onChange={(e) => setDs({ ...ds, fontSize: e.target.value as FontSizeOption })}
                className="w-full px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="sm">Small</option>
                <option value="base">Standard</option>
                <option value="lg">Large</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs text-slate-600 dark:text-slate-400 mb-1.5">
              List colour theme
            </span>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'blue', label: 'Blue', hex: '#2563EB' },
                  { id: 'indigo', label: 'Indigo', hex: '#4F46E5' },
                  { id: 'emerald', label: 'Emerald', hex: '#059669' },
                  { id: 'teal', label: 'Teal', hex: '#0D9488' },
                  { id: 'slate', label: 'Slate', hex: '#334155' },
                ] as Array<{ id: ColorTheme; label: string; hex: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDs({ ...ds, colorTheme: opt.id })}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    ds.colorTheme === opt.id
                      ? 'border-slate-900 dark:border-white bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: opt.hex }} />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg text-sm font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Apply settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
