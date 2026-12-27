import { useState } from 'react';
import { Eye, EyeOff, Mail, Lock, Moon, Sun, ArrowRight, Check, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { getFirebaseErrorMessage } from '../lib/firebase';
import { validateEmail, validatePassword } from '../utils/taskLogic';

type AuthMode = 'login' | 'reset';

const AUTH_HERO_IMG = '/src/assets/images/auth_hero_workspace_1798386434082.jpg';

export function AuthView() {
  const { signInWithEmail, signInWithGoogle, resetPassword, accessDeniedMessage, clearAccessDenied } =
    useAuth();
  const { theme, toggleThemeLocal } = useTheme();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setNotice('');
    clearAccessDenied();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    clearAccessDenied();

    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    if (mode === 'login') {
      const pwErr = validatePassword(password, false);
      if (pwErr) {
        setError(pwErr);
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await resetPassword(email);
        setNotice('Password reset instructions were sent if this email matches the owner account.');
      }
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    clearAccessDenied();
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(getFirebaseErrorMessage(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  const displayedError = error || accessDeniedMessage || '';

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F6F8FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9]">
      {/* Editorial left hero column */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-[#1E3A5F]">
        {!imgFailed ? (
          <img
            src={AUTH_HERO_IMG}
            alt="Sunlit minimalist wooden workspace with open planner notebook and slate-blue pen"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1E3A5F] via-[#2563EB]/80 to-[#0F172A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/35 to-slate-950/20" />

        <div className="relative z-10 p-10 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-white">
            <div className="w-8 h-8 rounded-lg bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center">
              <Check className="w-4 h-4 stroke-[2.5]" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight">Cadence</span>
          </div>
        </div>

        <div className="relative z-10 p-10 xl:p-14 max-w-xl">
          <h1 className="font-display text-3xl xl:text-[42px] font-semibold tracking-tight text-white leading-[1.15] [text-wrap:balance] mb-3.5">
            Plan today calmly. Schedule tomorrow ahead.
          </h1>
          <p className="text-[15px] text-slate-200/90 leading-relaxed mb-5 max-w-md">
            Spreadsheet-style daily task sheets, independent Sunday schedules, live progress graphs, and Nemotron 3 Ultra coaching — privately synced.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-200/85">
            <span className="whitespace-nowrap">Owner-only access</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Date-wise history</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Nemotron 3 Ultra</span>
          </div>
        </div>
      </div>

      {/* Right login column */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col min-h-screen">
        <div className="flex items-center justify-between px-6 sm:px-10 py-6">
          <div className="flex items-center gap-2 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-[#2563EB] text-white flex items-center justify-center">
              <Check className="w-4 h-4 stroke-[2.5]" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight">Cadence</span>
          </div>
          <div className="hidden lg:block" />
          <button
            type="button"
            onClick={toggleThemeLocal}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        <main className="flex-1 flex items-center justify-center px-6 sm:px-10 pb-12">
          <div className="w-full max-w-[400px]">
            <div className="mb-7">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] mb-2">
                <ShieldCheck className="w-4 h-4" />
                <span>Private personal workspace</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 mb-2">
                {mode === 'login' ? 'Owner sign in' : 'Reset password'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {mode === 'login'
                  ? 'Sign in with the designated owner account. Public registration is disabled.'
                  : 'Enter the owner email address to receive a password reset link.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              {mode === 'login' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="auth-password"
                      className="text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl text-sm bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {displayedError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 leading-relaxed"
                >
                  {displayedError}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="px-3.5 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs text-blue-700 dark:text-blue-300 leading-relaxed"
                >
                  {notice}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || googleBusy}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>
                  {submitting ? 'Verifying...' : mode === 'login' ? 'Sign in' : 'Send reset link'}
                </span>
                {!submitting && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>

            {mode === 'reset' ? (
              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Back to sign in
                </button>
              </div>
            ) : (
              <>
                <div className="relative my-6 flex items-center">
                  <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                  <span className="px-3 text-xs text-slate-500 dark:text-slate-400">or</span>
                  <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleBusy || submitting}
                  className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <span>{googleBusy ? 'Connecting...' : 'Continue with Google'}</span>
                </button>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
