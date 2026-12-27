import {
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  CalendarClock,
  CalendarRange,
  Check,
  Compass,
  FolderKanban,
  History,
  Inbox,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Settings,
  Sun,
  Table2,
  Target,
  Timer,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { UserProfile } from '../types';
import type { WorkspaceView } from '../types/workspace';
import { getInitials } from '../utils/taskLogic';
import { PWAInstallButton } from './PWAInstallButton';

interface WorkspaceSidebarProps {
  activeView: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
  onRequestLogout: () => void;
  profile: UserProfile | null;
  unreadNotifications: number;
  todayPending: number;
  tomorrowPending: number;
  inboxCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: WorkspaceView; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    label: 'Core',
    items: [
      { id: 'home', label: 'Home Dashboard', icon: LayoutDashboard },
      { id: 'sheet', label: 'Daily Task Sheet', icon: Table2 },
      { id: 'today', label: 'Today', icon: Sun },
      { id: 'tomorrow', label: 'Tomorrow', icon: CalendarClock },
    ],
  },
  {
    label: 'Planning & Focus',
    items: [
      { id: 'weekly', label: 'Weekly Planner', icon: CalendarRange },
      { id: 'calendar', label: 'Calendar', icon: Calendar },
      { id: 'focus', label: 'Focus Mode', icon: Timer },
      { id: 'lists', label: 'All Task Lists', icon: FolderKanban },
      { id: 'inbox', label: 'Inbox', icon: Inbox },
    ],
  },
  {
    label: 'Life OS',
    items: [
      { id: 'goals', label: 'Goals', icon: Target },
      { id: 'journal', label: 'Daily Journal', icon: BookOpen },
      { id: 'notes', label: 'Knowledge Vault', icon: BookMarked },
      { id: 'journey', label: 'My Journey', icon: Compass },
      { id: 'history', label: 'Task History', icon: History },
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Assistant & System',
    items: [
      { id: 'ai', label: 'AI Agent', icon: MessageSquareText },
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'settings', label: 'Settings', icon: Settings },
      { id: 'profile', label: 'Profile', icon: UserIcon },
    ],
  },
];

export function WorkspaceSidebar({
  activeView,
  onNavigate,
  onRequestLogout,
  profile,
  unreadNotifications,
  todayPending,
  tomorrowPending,
  inboxCount,
  mobileOpen,
  onCloseMobile,
}: WorkspaceSidebarProps) {
  const getCount = (id: WorkspaceView): number | null => {
    if (id === 'today' && todayPending > 0) return todayPending;
    if (id === 'tomorrow' && tomorrowPending > 0) return tomorrowPending;
    if (id === 'inbox' && inboxCount > 0) return inboxCount;
    if (id === 'notifications' && unreadNotifications > 0) return unreadNotifications;
    return null;
  };

  const content = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F172A] border-r border-slate-200 dark:border-slate-800 w-[256px]">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-100 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0">
            <Check className="w-4 h-4 stroke-[2.5]" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Cadence
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Workspace navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {group.label}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              const count = getCount(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    onCloseMobile();
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 text-[#1D4ED8] dark:text-[#93C5FD]'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {count !== null && (
                    <span
                      className={`text-xs tabular-nums ${
                        active ? 'font-semibold text-[#1D4ED8] dark:text-[#93C5FD]' : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}

        <div className="my-2 border-t border-slate-100 dark:border-slate-800" />
        <button
          type="button"
          onClick={() => {
            onCloseMobile();
            onRequestLogout();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-600 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/35 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </nav>

      <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 shrink-0">
        <div className="px-1">
          <PWAInstallButton />
        </div>
        <button
          type="button"
          onClick={() => {
            onNavigate('profile');
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 text-left cursor-pointer"
        >
          {profile?.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.name}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#EFF6FF] dark:bg-[#1E3A8A]/50 text-[#1D4ED8] dark:text-[#93C5FD] flex items-center justify-center text-xs font-semibold shrink-0">
              {getInitials(profile?.name || 'Owner')}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {profile?.name || 'Owner'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {profile?.email || ''}
            </p>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-slate-950/40" onClick={onCloseMobile} />
          <div className="relative z-10 h-full shadow-2xl">{content}</div>
        </div>
      )}
    </>
  );
}
