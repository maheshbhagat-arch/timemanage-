import { useState } from 'react';
import { CheckCircle2, LogOut, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import profileBanner from '../assets/images/profile_banner_calm_1798386430905.jpg';
import type { DateFormatOption, UserProfile } from '../types';
import type { TaskList, TaskOccurrence, TaskTemplate } from '../types/workspace';
import { formatAbsoluteDate, getInitials, getLocalDateString } from '../utils/taskLogic';

interface WorkspaceProfileViewProps {
  user: User;
  profile: UserProfile | null;
  lists: TaskList[];
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  dateFormat: DateFormatOption;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<boolean>;
  onRequestLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export function WorkspaceProfileView({
  user,
  profile,
  lists,
  allTasks,
  allOccurrences,
  dateFormat,
  onResendVerification,
  onRefreshVerification,
  onRequestLogout,
  onNotify,
}: WorkspaceProfileViewProps) {
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);

  const activeLists = lists.filter((l) => !l.isArchived).length;
  const activeTemplates = allTasks.filter((t) => !t.isDeleted && !t.isArchived).length;
  const totalCompleted = allOccurrences.filter((o) => o.status === 'completed').length;
  const totalSkipped = allOccurrences.filter((o) => o.status === 'skipped').length;
  const memberSince = profile?.createdAt
    ? formatAbsoluteDate(getLocalDateString(profile.createdAt), dateFormat)
    : user.metadata.creationTime
      ? new Date(user.metadata.creationTime).toLocaleDateString()
      : '—';

  const handleResend = async () => {
    setSending(true);
    try {
      await onResendVerification();
      onNotify('success', 'Verification email sent.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to send verification email.');
    } finally {
      setSending(false);
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    try {
      const verified = await onRefreshVerification();
      onNotify(verified ? 'success' : 'info', verified ? 'Email is verified.' : 'Email is still pending verification.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Profile
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Private owner-only workspace locked to your verified account.
        </p>
      </div>

      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="h-36 sm:h-44 w-full overflow-hidden relative bg-slate-200 dark:bg-slate-800">
          <img
            src={profileBanner}
            alt="Calm workspace banner"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/35 to-transparent" />
        </div>

        <div className="px-6 pb-6">
          <div className="-mt-10 relative flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
            <div className="flex items-end gap-4">
              {profile?.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-2xl object-cover border-4 border-white dark:border-[#111827] shadow-md bg-white"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl border-4 border-white dark:border-[#111827] shadow-md bg-[#2563EB] text-white flex items-center justify-center font-display text-2xl font-semibold">
                  {getInitials(profile?.name || 'Owner')}
                </div>
              )}
              <div className="pb-1">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {profile?.name || 'Owner'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  <span>{profile?.email || user.email}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRequestLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/35 hover:text-red-600 cursor-pointer self-start sm:self-end"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#2563EB]" /> Access mode
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100">Owner-only</span>
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70">
              <span className="text-slate-500 dark:text-slate-400">Member since</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 tabular-nums">{memberSince}</span>
            </div>
            <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <CheckCircle2
                  className={`w-4 h-4 ${user.emailVerified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-500'}`}
                />
                Email verification: {user.emailVerified ? 'Verified' : 'Pending verification'}
              </span>
              {!user.emailVerified && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResend}
                    disabled={sending}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {sending ? 'Sending...' : 'Send link'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRefresh}
                    disabled={checking}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Real lifetime workspace stats */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        {[
          { label: 'Active lists', value: activeLists },
          { label: 'Active tasks', value: activeTemplates },
          { label: 'Total completed', value: totalCompleted },
          { label: 'Total skipped', value: totalSkipped },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 px-5 py-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
              {item.value}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
