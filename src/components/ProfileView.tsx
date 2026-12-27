import { useState } from 'react';
import { CheckCircle2, MailCheck, RefreshCw, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { TaskItem } from '../types';
import {
  computeTaskStats,
  formatTimestampDisplay,
  getInitials,
} from '../utils/taskLogic';

const PROFILE_BANNER_IMG = '/src/assets/images/profile_banner_calm_1798386430905.jpg';

interface ProfileViewProps {
  tasks: TaskItem[];
  todayStr: string;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onRequestLogout: () => void;
}

export function ProfileView({
  tasks,
  todayStr,
  onNotify,
  onRequestLogout,
}: ProfileViewProps) {
  const { user, profile, resendVerificationEmail, refreshVerificationStatus } = useAuth();
  const [bannerFailed, setBannerFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);

  const stats = computeTaskStats(tasks, todayStr);
  const trashedCount = tasks.filter((t) => t.isDeleted).length;
  const dateFormat = profile?.preferences.dateFormat || 'MMM d, yyyy';
  const timeFormat = profile?.preferences.timeFormat || '12h';

  const handleResend = async () => {
    setSending(true);
    try {
      await resendVerificationEmail();
      onNotify('success', 'Verification email sent. Check your inbox.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to send email.');
    } finally {
      setSending(false);
    }
  };

  const handleRefresh = async () => {
    setChecking(true);
    try {
      const verified = await refreshVerificationStatus();
      onNotify(
        verified ? 'success' : 'info',
        verified ? 'Email verified successfully.' : 'Email is not verified yet.'
      );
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
          Your private account information and lifetime task overview.
        </p>
      </div>

      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="relative h-36 sm:h-44 overflow-hidden bg-gradient-to-r from-[#DBEAFE] via-[#EFF6FF] to-[#BFDBFE] dark:from-[#1E293B] dark:via-[#1E3A5F] dark:to-[#0F172A]">
          {!bannerFailed && (
            <img
              src={PROFILE_BANNER_IMG}
              alt="Frosted light-blue architectural glass banner"
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <div className="px-6 pb-6">
          <div className="relative -mt-10 mb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              {profile?.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 rounded-2xl object-cover border-4 border-white dark:border-[#111827] bg-white shadow-sm"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-[#2563EB] text-white border-4 border-white dark:border-[#111827] flex items-center justify-center font-display text-2xl font-semibold shadow-sm">
                  {getInitials(profile?.name || 'User')}
                </div>
              )}
              <div className="pb-1">
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {profile?.name}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">{profile?.email}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRequestLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/35 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors cursor-pointer self-start sm:self-auto"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-4">
            <span>
              Member since {formatTimestampDisplay(profile?.createdAt ?? null, dateFormat, timeFormat)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              {user?.emailVerified ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    Email verified
                  </span>
                </>
              ) : (
                <span className="text-amber-700 dark:text-amber-400 font-medium">
                  Email verification pending
                </span>
              )}
            </span>
          </div>

          {user && !user.emailVerified && (
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={sending}
                onClick={handleResend}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-60"
              >
                <MailCheck className="w-3.5 h-3.5" />
                {sending ? 'Sending...' : 'Send verification email'}
              </button>
              <button
                type="button"
                disabled={checking}
                onClick={handleRefresh}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {checking ? 'Checking...' : "I've verified"}
              </button>
            </div>
          )}
        </div>
      </section>

      <section aria-label="Account summary" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total saved', value: stats.total },
          { label: 'Completed', value: stats.completed },
          { label: 'Pending', value: stats.pending },
          { label: 'In trash', value: trashedCount },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">{item.label}</p>
            <p className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {item.value}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
