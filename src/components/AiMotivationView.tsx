import { useEffect, useState } from 'react';
import { Send, RefreshCw, AlertCircle, CheckCircle2, MessageSquareText } from 'lucide-react';
import {
  askNemotron,
  fetchAiStatus,
  testAiConnection,
  type AiStatusResponse,
} from '../services/aiService';
import type {
  AiDailyCache,
  AiPreferences,
  MotivationStyle,
  TaskList,
  TaskOccurrence,
  TaskTemplate,
} from '../types/workspace';
import { buildAiContextSnapshot } from '../utils/recurrenceEngine';

interface AiMotivationViewProps {
  lists: TaskList[];
  allTasks: TaskTemplate[];
  allOccurrences: TaskOccurrence[];
  todayStr: string;
  timezone: string;
  aiPrefs: AiPreferences;
  dailyCache: AiDailyCache | null;
  onSaveAiPrefs: (prefs: AiPreferences) => Promise<void>;
  onSaveDailyCache: (cache: AiDailyCache) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

const QUICK_PROMPTS: Array<{
  mode: 'greeting' | 'analyze_today' | 'focus_plan' | 'order_pending' | 'evening_summary' | 'weekly_analysis' | 'missed_tasks';
  label: string;
}> = [
  { mode: 'greeting', label: 'Morning greeting' },
  { mode: 'analyze_today', label: 'Analyze today' },
  { mode: 'focus_plan', label: 'Daily focus plan' },
  { mode: 'order_pending', label: 'Order pending tasks' },
  { mode: 'evening_summary', label: 'Evening summary' },
  { mode: 'weekly_analysis', label: 'Weekly productivity' },
  { mode: 'missed_tasks', label: 'Missed tasks check' },
];

export function AiMotivationView({
  lists,
  allTasks,
  allOccurrences,
  todayStr,
  timezone,
  aiPrefs,
  dailyCache,
  onSaveAiPrefs,
  onSaveDailyCache,
  onNotify,
}: AiMotivationViewProps) {
  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([]);

  const loadStatus = async () => {
    setStatusError(null);
    try {
      const s = await fetchAiStatus();
      setStatus(s);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to check AI backend status.');
    }
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAiConnection();
      if (res.ok) {
        setTestResult(`Connected (${res.latencyMs}ms): "${res.reply}"`);
        setStatus((prev) =>
          prev
            ? { ...prev, configured: true, usageToday: res.usageToday ?? prev.usageToday }
            : prev
        );
        onNotify('success', 'NVIDIA Nemotron 3 Ultra connected.');
      } else {
        setTestResult(`Failed: ${res.error || 'Unknown error'}`);
        onNotify('error', res.error || 'Connection test failed.');
      }
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  const runPrompt = async (
    mode:
      | 'greeting'
      | 'analyze_today'
      | 'focus_plan'
      | 'order_pending'
      | 'evening_summary'
      | 'weekly_analysis'
      | 'missed_tasks'
      | 'chat',
    customMessage?: string
  ) => {
    if (!aiPrefs.enabled) {
      onNotify('info', 'AI Assistant is turned OFF. Toggle it ON below to continue.');
      return;
    }

    const context = buildAiContextSnapshot(lists, allTasks, allOccurrences, todayStr, timezone);
    const displayUserText =
      customMessage ||
      QUICK_PROMPTS.find((q) => q.mode === mode)?.label ||
      'Generate coaching insight';

    setBusy(true);
    setMessages((prev) => [...prev, { role: 'user', content: displayUserText }]);

    try {
      const res = await askNemotron({
        mode,
        message: customMessage,
        context,
        motivationStyle: aiPrefs.motivationStyle,
        history: messages.slice(-6),
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
      setStatus((prev) =>
        prev
          ? { ...prev, usageToday: res.usageToday, dailyLimit: res.dailyLimit }
          : prev
      );
      if (mode === 'greeting') {
        await onSaveDailyCache({
          date: todayStr,
          greeting: res.reply,
          model: res.model,
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach NVIDIA Nemotron API.';
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: `Error: ${msg}` },
      ]);
      onNotify('error', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || busy) return;
    setChatInput('');
    await runPrompt('chat', trimmed);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            AI Motivation Coach
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Powered exclusively by NVIDIA Nemotron 3 Ultra 550B-A55B using your real task records.
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer self-start sm:self-auto">
          <input
            type="checkbox"
            checked={aiPrefs.enabled}
            onChange={(e) => onSaveAiPrefs({ ...aiPrefs, enabled: e.target.checked })}
            className="w-4 h-4 accent-[#2563EB]"
          />
          <span>AI Assistant {aiPrefs.enabled ? 'ON' : 'OFF'}</span>
        </label>
      </div>

      {/* Cached Daily Greeting */}
      {dailyCache && dailyCache.date === todayStr && (
        <div className="rounded-2xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 border border-blue-200/80 dark:border-blue-900/60 p-5">
          <p className="text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD] mb-1.5">
            Cached daily greeting · {todayStr}
          </p>
          <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
            {dailyCache.greeting}
          </p>
        </div>
      )}

      {/* Backend connection & configuration card (NO model dropdown!) */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {status?.configured ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              )}
              <span>
                {status?.configured
                  ? 'NVIDIA API key configured'
                  : 'NVIDIA API key not configured'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Model: nvidia/nemotron-3-ultra-550b-a55b · Usage today:{' '}
              {status ? `${status.usageToday}/${status.dailyLimit}` : '—'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Motivation coaching style"
              value={aiPrefs.motivationStyle}
              onChange={(e) =>
                onSaveAiPrefs({
                  ...aiPrefs,
                  motivationStyle: e.target.value as MotivationStyle,
                })
              }
              className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
            >
              <option value="hinglish_coach">Style: Hinglish coach</option>
              <option value="encouraging">Style: Warm &amp; encouraging</option>
              <option value="direct">Style: Direct &amp; crisp</option>
            </select>

            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} />
              {testing ? 'Testing...' : 'Test connection'}
            </button>
          </div>
        </div>

        {!status?.configured && (
          <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 leading-relaxed space-y-1">
            <p className="font-semibold">One-time secure setup required</p>
            <p>
              Open <strong>Settings → Secrets</strong> in AI Studio (or your backend environment variables) and add{' '}
              <code className="font-mono px-1 rounded bg-amber-100 dark:bg-amber-900/50">NVIDIA_API_KEY</code>{' '}
              with your key from <code className="font-mono">build.nvidia.com</code>, then restart the server. The key stays strictly on the backend and is never sent to the browser.
            </p>
          </div>
        )}

        {statusError && (
          <p className="text-xs text-red-600 dark:text-red-400">{statusError}</p>
        )}
        {testResult && (
          <p className="text-xs font-mono text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
            {testResult}
          </p>
        )}
      </section>

      {/* Quick coaching actions */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q.mode}
            type="button"
            disabled={busy || !aiPrefs.enabled}
            onClick={() => runPrompt(q.mode)}
            className="px-3.5 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#2563EB] hover:text-[#2563EB] cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {q.label}
          </button>
        ))}
      </div>

      {/* Chat panel */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-col min-h-[360px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[460px]">
          {messages.length === 0 ? (
            <div className="py-12 text-center">
              <MessageSquareText className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                Ask about your real schedule and progress
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try: &ldquo;What should I focus on today?&rdquo;, &ldquo;Which tasks am I regularly missing?&rdquo;, or &ldquo;How was my productivity this week?&rdquo;
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))
          )}
          {busy && (
            <p className="text-xs text-slate-500 dark:text-slate-400 animate-pulse">
              Nemotron 3 Ultra is analyzing your tasks...
            </p>
          )}
        </div>

        <form
          onSubmit={handleSendChat}
          className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            aria-label="Ask AI motivation coach"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Ask about your pending tasks, weekly progress, or focus order..."
            className="flex-1 px-3.5 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#2563EB] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !chatInput.trim() || !aiPrefs.enabled}
            aria-label="Send message to Nemotron"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>
    </div>
  );
}
