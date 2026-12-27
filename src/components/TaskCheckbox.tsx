import { useState } from 'react';
import { Check, Minus } from 'lucide-react';
import type { CheckboxStyle, OccurrenceStatus } from '../types/workspace';

interface TaskCheckboxProps {
  status: OccurrenceStatus;
  styleVariant: CheckboxStyle;
  accentHex?: string;
  label: string;
  onToggle: () => void;
}

export function TaskCheckbox({
  status,
  styleVariant,
  accentHex = '#2563EB',
  label,
  onToggle,
}: TaskCheckboxProps) {
  const [pop, setPop] = useState(false);
  const done = status === 'completed';
  const skipped = status === 'skipped';

  const handleClick = () => {
    setPop(true);
    setTimeout(() => setPop(false), 240);
    onToggle();
  };

  if (styleVariant === 'toggle') {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={done}
        aria-label={label}
        onClick={handleClick}
        style={done ? { backgroundColor: accentHex } : undefined}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
          done
            ? ''
            : skipped
              ? 'bg-amber-300 dark:bg-amber-700'
              : 'bg-slate-200 dark:bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            done ? 'translate-x-6' : skipped ? 'translate-x-3.5' : 'translate-x-1'
          }`}
        />
      </button>
    );
  }

  if (styleVariant === 'minimal') {
    return (
      <button
        type="button"
        aria-pressed={done}
        aria-label={label}
        onClick={handleClick}
        style={done ? { color: accentHex } : undefined}
        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 ${
          done ? '' : skipped ? 'text-amber-600 dark:text-amber-400' : 'text-slate-300 dark:text-slate-600 hover:text-slate-500'
        } ${pop ? 'animate-check-pop' : ''}`}
      >
        {skipped ? (
          <Minus className="w-4 h-4 stroke-[2.5]" />
        ) : (
          <Check className="w-5 h-5 stroke-[2.5]" />
        )}
      </button>
    );
  }

  const shapeClass = styleVariant === 'circle' ? 'rounded-full' : 'rounded-md';

  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={label}
      onClick={handleClick}
      style={
        done
          ? { backgroundColor: accentHex, borderColor: accentHex }
          : undefined
      }
      className={`w-5 h-5 ${shapeClass} border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
        done
          ? 'text-white'
          : skipped
            ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 hover:border-[#2563EB]'
      } ${pop ? 'animate-check-pop' : ''}`}
    >
      {done && (
        <svg viewBox="0 0 16 16" fill="none" className={`w-3.5 h-3.5 ${pop ? 'animate-check-draw' : ''}`}>
          <path
            d="M3.5 8.5L6.5 11.5L12.5 4.5"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {skipped && <Minus className="w-3 h-3 stroke-[2.5]" />}
    </button>
  );
}
