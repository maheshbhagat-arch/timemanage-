import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ColorTheme, GraphStyle } from '../types/workspace';
import type { DayProgressStats } from '../utils/recurrenceEngine';

const THEME_ACCENT: Record<ColorTheme, string> = {
  blue: '#2563EB',
  slate: '#334155',
  emerald: '#059669',
  indigo: '#4F46E5',
  teal: '#0D9488',
};

interface ListProgressWidgetProps {
  title: string;
  subtitle?: string;
  stats: DayProgressStats;
  graphStyle: GraphStyle;
  colorTheme: ColorTheme;
  showPercent?: boolean;
}

export function ListProgressWidget({
  title,
  subtitle,
  stats,
  graphStyle,
  colorTheme,
  showPercent = true,
}: ListProgressWidgetProps) {
  const accent = THEME_ACCENT[colorTheme] || '#2563EB';
  const chartData = [
    { name: 'Completed', value: stats.completed, color: accent },
    { name: 'Pending', value: stats.pending, color: '#CBD5E1' },
    { name: 'Skipped', value: stats.skipped, color: '#F59E0B' },
  ].filter((d) => d.value > 0);

  const fallbackEmpty = [{ name: 'Empty', value: 1, color: '#E2E8F0' }];
  const displayData = chartData.length > 0 ? chartData : fallbackEmpty;

  return (
    <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{subtitle}</p>
          )}
        </div>
        {showPercent && (
          <span
            className="font-display text-xl font-semibold tabular-nums shrink-0"
            style={{ color: accent }}
          >
            {stats.completionPercent}%
          </span>
        )}
      </div>

      {/* Live Recharts graph */}
      <div className="h-[136px] w-full">
        {graphStyle === 'bar' ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={[
                { label: 'Done', count: stats.completed, color: accent },
                { label: 'Pending', count: stats.pending, color: '#94A3B8' },
                { label: 'Skipped', count: stats.skipped, color: '#F59E0B' },
              ]}
              margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
            >
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip
                cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                contentStyle={{
                  backgroundColor: '#0F172A',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#F8FAFC',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={36}>
                <Cell fill={accent} />
                <Cell fill="#94A3B8" />
                <Cell fill="#F59E0B" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="relative h-full w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={displayData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={graphStyle === 'ring' ? 46 : 36}
                  outerRadius={56}
                  paddingAngle={chartData.length > 1 ? 3 : 0}
                  strokeWidth={0}
                >
                  {displayData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                {chartData.length > 0 && (
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      border: 'none',
                      borderRadius: '8px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                )}
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 tabular-nums leading-none">
                {stats.completed}/{stats.total}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">done</span>
            </div>
          </div>
        )}
      </div>

      {/* Stat breakdown row */}
      <div className="grid grid-cols-5 gap-1 pt-2 border-t border-slate-100 dark:border-slate-800 text-center">
        {[
          { label: 'Total', value: stats.total, cls: 'text-slate-900 dark:text-slate-100' },
          { label: 'Done', value: stats.completed, cls: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Pending', value: stats.pending, cls: 'text-slate-700 dark:text-slate-300' },
          { label: 'Skipped', value: stats.skipped, cls: 'text-amber-600 dark:text-amber-400' },
          { label: 'Overdue', value: stats.overdue, cls: 'text-red-600 dark:text-red-400' },
        ].map((item) => (
          <div key={item.label}>
            <p className={`text-sm font-semibold tabular-nums ${item.cls}`}>{item.value}</p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">{item.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
