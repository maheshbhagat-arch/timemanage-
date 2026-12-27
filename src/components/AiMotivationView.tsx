import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  KeyRound,
  MessageSquareText,
  RefreshCw,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  askNemotron,
  fetchAiStatus,
  testAiConnection,
  type AiStatusResponse,
} from '../services/aiService';
import type {
  AgentActionLog,
  AiDailyCache,
  AiPreferences,
  MotivationStyle,
  ProposedAgentAction,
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
  agentActions: AgentActionLog[];
  onSaveAiPrefs: (prefs: AiPreferences) => Promise<void>;
  onSaveDailyCache: (cache: AiDailyCache) => Promise<void>;
  onExecuteAgentAction: (action: ProposedAgentAction) => Promise<string>;
  onCancelAgentAction: (action: ProposedAgentAction) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
  proposedActions?: Array<ProposedAgentAction & { state: 'pending' | 'executed' | 'cancelled' | 'failed'; resultText?: string }>;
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
  agentActions,
  onSaveAiPrefs,
  onSaveDailyCache,
  onExecuteAgentAction,
  onCancelAgentAction,
  onNotify,
}: AiMotivationViewProps) {
  const [tab, setTab] = useState<'chat' | 'activity' | 'setup'>('chat');
  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [enableAgentTools, setEnableAgentTools] = useState(true);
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
    void loadStatus();
  }, []);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAiConnection();
      if (res.ok) {
        setTestResult(`Connected (${res.latencyMs}ms): "${res.reply}"`);
        setStatus((prev) =>
          prev ? { ...prev, configured: true, usageToday: res.usageToday ?? prev.usageToday } : prev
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

  const updateActionState = (
    msgIdx: number,
    actionId: string,
    state: 'executed' | 'cancelled' | 'failed',
    resultText?: string
  ) => {
    setMessages((prev) =>
      prev.map((m, idx) => {
        if (idx !== msgIdx || !m.proposedActions) return m;
        return {
          ...m,
          proposedActions: m.proposedActions.map((a) =>
            a.id === actionId ? { ...a, state, resultText } : a
          ),
        };
      })
    );
  };

  const handleConfirmProposed = async (msgIdx: number, action: ProposedAgentAction) => {
    try {
      const resultText = await onExecuteAgentAction(action);
      updateActionState(msgIdx, action.id, 'executed', resultText);
      onNotify('success', resultText);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed.';
      updateActionState(msgIdx, action.id, 'failed', msg);
      onNotify('error', msg);
    }
  };

  const handleRejectProposed = async (msgIdx: number, action: ProposedAgentAction) => {
    await onCancelAgentAction(action);
    updateActionState(msgIdx, action.id, 'cancelled', 'Cancelled by user');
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

    const historySnapshot = aiPrefs.memoryEnabled
      ? messages.slice(-8).map((m) => ({ role: m.role, content: m.content }))
      : [];

    setBusy(true);
    setMessages((prev) => [...prev, { role: 'user', content: displayUserText }]);

    try {
      const res = await askNemotron({
        mode,
        message: customMessage,
        context,
        motivationStyle: aiPrefs.motivationStyle,
        enableTools: mode === 'chat' && enableAgentTools,
        history: historySnapshot,
      });

      const preparedActions = (res.actions ?? []).map((a) => ({
        ...a,
        state: 'pending' as const,
      }));

      const assistantMsgIndex = messages.length + 1;
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          proposedActions: preparedActions.length > 0 ? preparedActions : undefined,
        },
      ]);

      // Automatically run safe non-destructive tool actions
      for (const act of preparedActions) {
        if (!act.requiresConfirmation) {
          try {
            const resultText = await onExecuteAgentAction(act);
            updateActionState(assistantMsgIndex, act.id, 'executed', resultText);
            onNotify('success', resultText);
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Action failed.';
            updateActionState(assistantMsgIndex, act.id, 'failed', msg);
          }
        }
      }

      setStatus((prev) =>
        prev ? { ...prev, usageToday: res.usageToday, dailyLimit: res.dailyLimit } : prev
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
      setMessages((prev) => [...prev, { role: 'assistant', content: `Error: ${msg}` }]);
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
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            AI Personal Agent
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Powered strictly by NVIDIA Nemotron 3 Ultra 550B-A55B — coaching, planning &amp; task actions.
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer self-start sm:self-auto">
          <input
            type="checkbox"
            checked={aiPrefs.enabled}
            onChange={(e) => onSaveAiPrefs({ ...aiPrefs, enabled: e.target.checked })}
            className="w-4 h-4 accent-[#2563EB]"
          />
          <span>AI Agent {aiPrefs.enabled ? 'ON' : 'OFF'}</span>
        </label>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/90 w-fit">
        {[
          { id: 'chat' as const, label: 'Agent Chat', icon: MessageSquareText },
          { id: 'activity' as const, label: `Activity Log (${agentActions.length})`, icon: Activity },
          { id: 'setup' as const, label: 'API Setup & Preferences', icon: KeyRound },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                active
                  ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Status strip */}
      <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {status?.configured ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            )}
            <span>
              {status?.configured ? 'NVIDIA API key connected' : 'NVIDIA API key not configured'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            Model: nvidia/nemotron-3-ultra-550b-a55b · Usage today:{' '}
            {status ? `${status.usageToday}/${status.dailyLimit}` : '—'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Motivation coaching personality"
            value={aiPrefs.motivationStyle}
            onChange={(e) =>
              onSaveAiPrefs({
                ...aiPrefs,
                motivationStyle: e.target.value as MotivationStyle,
              })
            }
            className="px-3 py-2 rounded-lg text-xs font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
          >
            <option value="hinglish_coach">Coach: Supportive Hinglish</option>
            <option value="strict_discipline">Coach: Strict Discipline</option>
            <option value="encouraging">Coach: Friendly &amp; Warm</option>
            <option value="direct">Coach: Professional &amp; Direct</option>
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
      </section>

      {statusError && (
        <p className="text-xs text-red-600 dark:text-red-400">{statusError}</p>
      )}
      {testResult && (
        <p className="text-xs font-mono text-slate-700 dark:text-slate-300 bg-white dark:bg-[#111827] px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800">
          {testResult}
        </p>
      )}

      {tab === 'setup' ? (
        <div className="space-y-4">
          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
              <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <h2 className="font-display font-semibold text-slate-900 dark:text-slate-100">
                  NVIDIA API key kaha lagani hai? (Secure backend setup)
                </h2>
                <p>
                  Security ke liye private API key kabhi bhi browser/frontend code (<code className="font-mono text-xs px-1 rounded bg-slate-100 dark:bg-slate-800">src/</code>) me nahi rakhni chahiye — warna DevTools se koi bhi key dekh sakta hai.
                </p>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs font-mono">
                  <p className="font-sans font-semibold text-slate-900 dark:text-slate-100">
                    Option 1 (AI Studio — Recommended):
                  </p>
                  <p className="font-sans text-slate-600 dark:text-slate-400">
                    Open <strong>Settings → Secrets</strong> → Add secret name{' '}
                    <code className="font-mono text-slate-900 dark:text-slate-100">NVIDIA_API_KEY</code>{' '}
                    with your <code className="font-mono">nvapi-...</code> key from{' '}
                    <code className="font-mono">build.nvidia.com</code>, then restart the server.
                  </p>
                  <p className="font-sans font-semibold text-slate-900 dark:text-slate-100 pt-2">
                    Option 2 (Local / Self-hosted server root <code className="font-mono">.env</code>):
                  </p>
                  <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 overflow-x-auto">
{`NVIDIA_API_KEY="nvapi-your-key-here"
NVIDIA_MODEL="nvidia/nemotron-3-ultra-550b-a55b"`}
                  </pre>
                  <p className="font-sans text-slate-500 dark:text-slate-400 pt-1">
                    Backend file <code className="font-mono">/server.ts</code> reads <code className="font-mono">process.env.NVIDIA_API_KEY</code> and calls <code className="font-mono">https://integrate.api.nvidia.com/v1/chat/completions</code>.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              AI automation preferences
            </h2>
            <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Daily startup motivation popup
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Show welcome motivation modal automatically when the app opens each day.
                </p>
              </div>
              <input
                type="checkbox"
                checked={aiPrefs.greetingPopupEnabled}
                onChange={(e) =>
                  onSaveAiPrefs({ ...aiPrefs, greetingPopupEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#2563EB]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 py-2 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Instant motivation on task completion
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Call Nemotron for a short Hinglish boost whenever you tick a task Done.
                </p>
              </div>
              <input
                type="checkbox"
                checked={aiPrefs.completionBoostEnabled}
                onChange={(e) =>
                  onSaveAiPrefs({ ...aiPrefs, completionBoostEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#2563EB]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 py-2 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Conversation memory
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Send the last few chat messages so Nemotron understands follow-up commands.
                </p>
              </div>
              <input
                type="checkbox"
                checked={aiPrefs.memoryEnabled}
                onChange={(e) =>
                  onSaveAiPrefs({ ...aiPrefs, memoryEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#2563EB]"
              />
            </label>
          </section>
        </div>
      ) : tab === 'activity' ? (
        <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              AI Agent Activity Log
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Every task, goal, list, or note action executed or cancelled via Nemotron tool calling.
            </p>
          </div>
          {agentActions.length === 0 ? (
            <div className="py-14 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No AI actions recorded yet. Try asking &ldquo;Kal ke liye Maths revision task bana do&rdquo; in Agent Chat.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {agentActions.map((act) => (
                <div key={act.actionId} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-slate-900 dark:text-slate-100 truncate">
                      {act.summary}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {act.toolName} · {new Date(act.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-medium capitalize shrink-0 ${
                      act.status === 'executed'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : act.status === 'failed'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {act.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className="space-y-4">
          {dailyCache && dailyCache.date === todayStr && (
            <div className="rounded-2xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 border border-blue-200/80 dark:border-blue-900/60 p-4">
              <p className="text-xs font-medium text-[#1D4ED8] dark:text-[#93C5FD] mb-1">
                Today&apos;s cached motivation · {todayStr}
              </p>
              <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                {dailyCache.greeting}
              </p>
            </div>
          )}

          {!status?.configured && (
            <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>
                Add <code className="font-mono px-1 rounded bg-amber-100 dark:bg-amber-900/50">NVIDIA_API_KEY</code> in{' '}
                <strong>Settings → Secrets</strong> (never in frontend code) to activate live Nemotron responses.
              </span>
              <button
                type="button"
                onClick={() => setTab('setup')}
                className="font-semibold underline cursor-pointer shrink-0 self-start sm:self-auto"
              >
                View setup guide
              </button>
            </div>
          )}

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

          <section className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-col min-h-[380px]">
            <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[480px]">
              {messages.length === 0 ? (
                <div className="py-12 text-center">
                  <MessageSquareText className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-1">
                    Ask your AI coach or give direct task commands
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Try: &ldquo;Kal ke liye Morning Revision task bana do&rdquo;, &ldquo;What should I focus on today?&rdquo;, or &ldquo;Create a monthly goal for React mastery&rdquo;.
                  </p>
                </div>
              ) : (
                messages.map((msg, idx) => (
                  <div key={idx} className="space-y-2">
                    <div className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                          msg.role === 'user'
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>

                    {msg.proposedActions && msg.proposedActions.length > 0 && (
                      <div className="space-y-2 max-w-[85%]">
                        {msg.proposedActions.map((act) => (
                          <div
                            key={act.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {act.summary}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {act.tool}
                                {act.resultText ? ` · ${act.resultText}` : ''}
                              </p>
                            </div>
                            {act.state === 'pending' && act.requiresConfirmation ? (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmProposed(idx, act)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2563EB] text-white font-medium cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" /> Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectProposed(idx, act)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" /> Cancel
                                </button>
                              </div>
                            ) : (
                              <span
                                className={`font-medium capitalize shrink-0 ${
                                  act.state === 'executed'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : act.state === 'failed'
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {act.state}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
              {busy && (
                <p className="text-xs text-slate-500 dark:text-slate-400 animate-pulse">
                  Nemotron 3 Ultra is thinking...
                </p>
              )}
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between px-1">
                <label className="inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableAgentTools}
                    onChange={(e) => setEnableAgentTools(e.target.checked)}
                    className="accent-[#2563EB] w-3.5 h-3.5"
                  />
                  <span>Allow AI Agent to propose &amp; run task actions (delete/move always ask confirmation)</span>
                </label>
              </div>
              <form onSubmit={handleSendChat} className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Ask AI personal agent"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask advice or say: 'Add a task for tomorrow at 7 AM'..."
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
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
