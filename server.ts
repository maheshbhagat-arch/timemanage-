import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const NVIDIA_MODEL = (process.env.NVIDIA_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b').trim();
const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'www.mahesh8448@gmail.com').trim().toLowerCase();
const DAILY_AI_LIMIT = 80;

// Load public Firebase config for projectId (verifyIdToken needs no IAM role)
let firebaseProjectId = process.env.VITE_FIREBASE_PROJECT_ID || '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    if (raw.projectId) firebaseProjectId = raw.projectId;
  }
} catch (err) {
  console.warn('Could not read firebase-applet-config.json:', err);
}

if (firebaseProjectId) {
  getApps().length ? getApp() : initializeApp({ projectId: firebaseProjectId });
}

interface AuthedRequest extends Request {
  decodedUser?: DecodedIdToken;
}

// Per-user daily usage tracking (in-memory counter per UTC day)
const usageByDay = new Map<string, number>();

function getUsageKey(uid: string): string {
  const todayKey = new Date().toISOString().slice(0, 10);
  return `${uid}:${todayKey}`;
}

function getUsageCount(uid: string): number {
  return usageByDay.get(getUsageKey(uid)) ?? 0;
}

function incrementUsage(uid: string): number {
  const key = getUsageKey(uid);
  const next = (usageByDay.get(key) ?? 0) + 1;
  usageByDay.set(key, next);
  return next;
}

// Verify Firebase ID token & enforce owner-only personal access
async function requireOwnerAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = header.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Missing Firebase ID token.' });
    return;
  }

  try {
    const decoded = await getAuth().verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    if (!decoded.email_verified || email !== OWNER_EMAIL) {
      res.status(403).json({
        error: 'Access denied. This personal workspace is restricted to the designated owner account.',
      });
      return;
    }
    req.decodedUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

function getNvidiaApiKey(): string {
  return (process.env.NVIDIA_API_KEY || '').trim();
}

async function callNemotron(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  maxTokens = 700,
  temperature = 0.5
): Promise<{ content: string; model: string }> {
  const apiKey = getNvidiaApiKey();
  if (!apiKey) {
    throw Object.assign(new Error('NVIDIA_API_KEY is not configured in server environment variables.'), {
      statusCode: 503,
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35000);

  try {
    const response = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: NVIDIA_MODEL,
        messages,
        max_tokens: maxTokens,
        temperature,
      }),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string } | string;
      detail?: string;
    };

    if (!response.ok) {
      const apiErr =
        typeof data.error === 'string'
          ? data.error
          : data.error?.message || data.detail || `NVIDIA API responded with HTTP ${response.status}.`;
      throw Object.assign(new Error(apiErr), { statusCode: response.status >= 500 ? 502 : response.status });
    }

    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw Object.assign(new Error('NVIDIA Nemotron returned an empty response.'), { statusCode: 502 });
    }

    return { content, model: NVIDIA_MODEL };
  } finally {
    clearTimeout(timeout);
  }
}

function buildSystemPrompt(mode: string, style: string, taskContext: string): string {
  const styleDesc =
    style === 'hinglish_coach'
      ? 'Use supportive, practical Hinglish (mix of simple Hindi and English, e.g. "Good Morning! Aaj ek fresh start hai...").'
      : style === 'direct'
        ? 'Use concise, direct, action-oriented English without fluff.'
        : 'Use warm, encouraging, practical English coaching.';

  const modeTaskMap: Record<string, string> = {
    greeting:
      'Write a short, energizing personalized morning greeting (2–3 sentences) referencing the real scheduled task count and first important task if available.',
    analyze_today:
      'Analyze today\'s scheduled task list concisely: total count, priorities, overdue items, and 2–3 practical recommendations.',
    focus_plan:
      'Generate a realistic, time-aware daily focus plan ordering the highest-impact pending tasks first.',
    order_pending:
      'Suggest the smartest execution order for all pending tasks today with a brief one-line reason for each.',
    evening_summary:
      'Deliver an honest, encouraging evening productivity summary comparing completed vs pending/skipped tasks and suggesting a clean wrap-up for tomorrow.',
    weekly_analysis:
      'Analyze weekly productivity using only the real counts provided. Highlight strongest days, weak spots, and 2 concrete consistency improvements.',
    missed_tasks:
      'Identify tasks that frequently stay incomplete or skipped based solely on the provided records, and give gentle practical fixes.',
    completion_boost:
      'Write one crisp, motivating 1-sentence message celebrating the task the user just completed.',
    chat:
      'Answer the user\'s question using ONLY the real task records in the context below.',
  };

  const taskInstruction = modeTaskMap[mode] || modeTaskMap.chat;

  return [
    'You are the personal productivity coach inside Cadence, a private single-owner daily task manager.',
    styleDesc,
    taskInstruction,
    'STRICT RULES:',
    '- Base EVERY statement strictly on the real Firestore task records provided below.',
    '- NEVER invent tasks, dates, or completion counts that are not in the data.',
    '- NEVER claim you modified, created, deleted, or rescheduled any task. Any schedule changes are suggestions requiring explicit user approval.',
    '- Format cleanly using short paragraphs or concise bullet points. Avoid robotic markdown clutter.',
    '',
    'REAL TASK CONTEXT (read-only snapshot):',
    taskContext || 'No task records provided.',
  ].join('\n');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Public health endpoint (no secrets exposed)
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, model: NVIDIA_MODEL });
  });

  // Authenticated AI status endpoint
  app.get('/api/ai/status', requireOwnerAuth, (req: AuthedRequest, res: Response) => {
    const uid = req.decodedUser!.uid;
    res.json({
      configured: Boolean(getNvidiaApiKey()),
      model: NVIDIA_MODEL,
      baseUrl: NVIDIA_BASE_URL,
      usageToday: getUsageCount(uid),
      dailyLimit: DAILY_AI_LIMIT,
    });
  });

  // Authenticated NVIDIA connection test endpoint
  app.post('/api/ai/test', requireOwnerAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.decodedUser!.uid;
    if (!getNvidiaApiKey()) {
      res.status(503).json({
        ok: false,
        configured: false,
        model: NVIDIA_MODEL,
        error:
          'NVIDIA_API_KEY is missing. Add NVIDIA_API_KEY in AI Studio Secrets (or backend environment variables) and restart the server.',
      });
      return;
    }

    const started = Date.now();
    try {
      const result = await callNemotron(
        [
          { role: 'system', content: 'Respond with exactly: Connected to Nemotron 3 Ultra.' },
          { role: 'user', content: 'Ping' },
        ],
        40,
        0.1
      );
      const usageToday = incrementUsage(uid);
      res.json({
        ok: true,
        configured: true,
        model: result.model,
        latencyMs: Date.now() - started,
        reply: result.content,
        usageToday,
        dailyLimit: DAILY_AI_LIMIT,
      });
    } catch (err) {
      const status =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode: number }).statusCode)
          : 500;
      res.status(status).json({
        ok: false,
        configured: true,
        model: NVIDIA_MODEL,
        error: err instanceof Error ? err.message : 'Connection test failed.',
      });
    }
  });

  // Authenticated Nemotron chat & productivity coaching endpoint
  app.post('/api/ai/chat', requireOwnerAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.decodedUser!.uid;
    if (!getNvidiaApiKey()) {
      res.status(503).json({
        configured: false,
        model: NVIDIA_MODEL,
        error:
          'NVIDIA_API_KEY is not configured on the backend server. Add your key in Settings → Secrets as NVIDIA_API_KEY.',
      });
      return;
    }

    const currentUsage = getUsageCount(uid);
    if (currentUsage >= DAILY_AI_LIMIT) {
      res.status(429).json({
        error: `Daily AI request limit (${DAILY_AI_LIMIT}) reached. Limit resets tomorrow.`,
        usageToday: currentUsage,
        dailyLimit: DAILY_AI_LIMIT,
      });
      return;
    }

    const body = req.body as {
      mode?: string;
      message?: string;
      context?: string;
      motivationStyle?: string;
      history?: Array<{ role?: string; content?: string }>;
    };

    const mode = typeof body.mode === 'string' ? body.mode.slice(0, 40) : 'chat';
    const userMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
    const taskContext = typeof body.context === 'string' ? body.context.slice(0, 12000) : '';
    const motivationStyle =
      typeof body.motivationStyle === 'string' ? body.motivationStyle.slice(0, 40) : 'hinglish_coach';

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: buildSystemPrompt(mode, motivationStyle, taskContext) },
    ];

    if (Array.isArray(body.history)) {
      for (const h of body.history.slice(-8)) {
        if ((h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string') {
          messages.push({ role: h.role, content: h.content.slice(0, 1500) });
        }
      }
    }

    messages.push({
      role: 'user',
      content: userMessage || `Please generate my ${mode.replace(/_/g, ' ')} based on my real tasks.`,
    });

    try {
      const result = await callNemotron(messages, mode === 'greeting' || mode === 'completion_boost' ? 220 : 800, 0.55);
      const usageToday = incrementUsage(uid);
      res.json({
        reply: result.content,
        model: result.model,
        usageToday,
        dailyLimit: DAILY_AI_LIMIT,
      });
    } catch (err) {
      const status =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? Number((err as { statusCode: number }).statusCode)
          : 500;
      res.status(status).json({
        error: err instanceof Error ? err.message : 'Unable to reach NVIDIA Nemotron API.',
        model: NVIDIA_MODEL,
      });
    }
  });

  // Mount Vite dev middleware in development, static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cadence server running on http://localhost:${PORT} (AI model: ${NVIDIA_MODEL})`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
