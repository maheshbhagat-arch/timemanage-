import { auth } from '../lib/firebase';
import type { MotivationStyle, ProposedAgentAction } from '../types/workspace';

export interface AiStatusResponse {
  configured: boolean;
  model: string;
  baseUrl: string;
  usageToday: number;
  dailyLimit: number;
}

export interface AiTestResponse {
  ok: boolean;
  configured: boolean;
  model: string;
  latencyMs?: number;
  reply?: string;
  usageToday?: number;
  dailyLimit?: number;
  error?: string;
}

export interface AiChatResponse {
  reply: string;
  model: string;
  actions?: ProposedAgentAction[];
  usageToday: number;
  dailyLimit: number;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in to use the AI assistant.');
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/status', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Unable to check AI connection status.');
  }
  return data as AiStatusResponse;
}

export async function testAiConnection(): Promise<AiTestResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/test', { method: 'POST', headers });
  const data = (await res.json().catch(() => ({}))) as AiTestResponse;
  return data;
}

export async function askNemotron(params: {
  mode:
    | 'greeting'
    | 'analyze_today'
    | 'focus_plan'
    | 'order_pending'
    | 'evening_summary'
    | 'weekly_analysis'
    | 'missed_tasks'
    | 'completion_boost'
    | 'journal_summary'
    | 'chat';
  message?: string;
  context: string;
  motivationStyle: MotivationStyle;
  enableTools?: boolean;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<AiChatResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `AI request failed (${res.status}).`);
  }
  return data as AiChatResponse;
}
