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
// STRICT SINGLE MODEL LOCK — DO NOT CHANGE OR ADD MODEL DROPDOWN
const NVIDIA_MODEL = (process.env.NVIDIA_MODEL || 'nvidia/nemotron-3-ultra-550b-a55b').trim();
const OWNER_EMAIL = (process.env.OWNER_EMAIL || 'www.mahesh8448@gmail.com').trim().toLowerCase();
const DAILY_AI_LIMIT = 150;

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
        error: 'Access denied. This personal workspace is restricted strictly to the designated owner account.',
      });
      return;
    }
    req.decodedUser = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
  }
}

/**
 * NVIDIA API KEY is read strictly on the backend server from environment variables.
 * Never place your NVIDIA_API_KEY inside any frontend file in src/.
 * Configure via AI Studio Settings -> Secrets (NVIDIA_API_KEY), or in a local gitignored .env file.
 */
function getNvidiaApiKey(): string {
  return (process.env.NVIDIA_API_KEY || '').trim();
}

interface NemotronMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface RawToolCall {
  id?: string;
  function?: {
    name?: string;
    arguments?: string;
  };
}

const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'createTask',
      description: 'Create a new task in the owner\'s task list (today, tomorrow, or any YYYY-MM-DD date).',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short task title.' },
          startDate: { type: 'string', description: 'YYYY-MM-DD date.' },
          priority: { type: 'string', enum: ['Low', 'Medium', 'High'] },
          reminderTime: { type: 'string', description: 'Optional HH:mm 24h time.' },
          recurrenceType: { type: 'string', enum: ['once', 'daily', 'weekdays', 'weekly'] },
          sundayRule: { type: 'string', enum: ['holiday', 'include', 'sunday_only'] },
          estimatedMinutes: { type: 'number', description: 'Estimated duration in minutes.' },
          category: { type: 'string' },
        },
        required: ['title', 'startDate'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'completeTask',
      description: 'Mark an existing task completed on a specific date.',
      parameters: {
        type: 'object',
        properties: {
          taskTitle: { type: 'string', description: 'Exact or partial task title.' },
          date: { type: 'string', description: 'YYYY-MM-DD date.' },
        },
        required: ['taskTitle'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'reopenTask',
      description: 'Restore a completed task back to pending on a date.',
      parameters: {
        type: 'object',
        properties: {
          taskTitle: { type: 'string' },
          date: { type: 'string' },
        },
        required: ['taskTitle'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'moveTaskToDate',
      description: 'Reschedule a task to a new YYYY-MM-DD date.',
      parameters: {
        type: 'object',
        properties: {
          taskTitle: { type: 'string' },
          targetDate: { type: 'string', description: 'YYYY-MM-DD target date.' },
        },
        required: ['taskTitle', 'targetDate'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'addSubtask',
      description: 'Add a subtask / mini checklist item to an existing task.',
      parameters: {
        type: 'object',
        properties: {
          taskTitle: { type: 'string' },
          subtaskTitle: { type: 'string' },
        },
        required: ['taskTitle', 'subtaskTitle'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'createTaskList',
      description: 'Create a new personal task list.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'createGoal',
      description: 'Create a personal goal (daily, weekly, monthly, yearly, long_term).',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          horizon: { type: 'string', enum: ['daily', 'weekly', 'monthly', 'yearly', 'long_term'] },
          targetDate: { type: 'string', description: 'YYYY-MM-DD target date.' },
          priority: { type: 'string', enum: ['Low', 'Medium', 'High'] },
        },
        required: ['title', 'horizon'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'createNote',
      description: 'Save a quick note, study note, or idea in the Knowledge Vault.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          content: { type: 'string' },
          category: { type: 'string', enum: ['quick', 'idea', 'study', 'project', 'link', 'reference'] },
        },
        required: ['title', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'deleteTask',
      description: 'Propose moving a task to Trash (always asks user confirmation before executing).',
      parameters: {
        type: 'object',
        properties: {
          taskTitle: { type: 'string' },
        },
        required: ['taskTitle'],
      },
    },
  },
];

const ALLOWLISTED_TOOLS = new Set(AGENT_TOOLS.map((t) => t.function.name));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function sanitizeToolProposal(raw: RawToolCall, idx: number) {
  const name = raw.function?.name || '';
  if (!ALLOWLISTED_TOOLS.has(name)) return null;

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(raw.function?.arguments || '{}') as Record<string, unknown>;
  } catch {
    return null;
  }

  const str = (v: unknown, max = 160) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

  switch (name) {
    case 'createTask': {
      const title = str(parsed.title, 160);
      const startDate = str(parsed.startDate, 10);
      if (!title || !DATE_RE.test(startDate)) return null;
      const priority =
        parsed.priority === 'High' || parsed.priority === 'Low' ? parsed.priority : 'Medium';
      const reminderTime = TIME_RE.test(str(parsed.reminderTime, 5)) ? str(parsed.reminderTime, 5) : '';
      const recurrenceType =
        parsed.recurrenceType === 'daily' ||
        parsed.recurrenceType === 'weekdays' ||
        parsed.recurrenceType === 'weekly'
          ? parsed.recurrenceType
          : 'once';
      const sundayRule =
        parsed.sundayRule === 'include' || parsed.sundayRule === 'sunday_only'
          ? parsed.sundayRule
          : 'holiday';
      const estimatedMinutes =
        typeof parsed.estimatedMinutes === 'number'
          ? Math.max(5, Math.min(600, Math.round(parsed.estimatedMinutes)))
          : 30;
      const category = str(parsed.category, 40) || 'Routine';
      return {
        id: raw.id || `act_${Date.now()}_${idx}`,
        tool: 'createTask',
        args: { title, startDate, priority, reminderTime, recurrenceType, sundayRule, estimatedMinutes, category },
        requiresConfirmation: false,
        summary: `Create task "${title}" on ${startDate} (${priority}${reminderTime ? ` · ${reminderTime}` : ''})`,
      };
    }
    case 'completeTask': {
      const taskTitle = str(parsed.taskTitle, 160);
      if (!taskTitle) return null;
      const date = DATE_RE.test(str(parsed.date, 10)) ? str(parsed.date, 10) : '';
      return {
        id: raw.id || `act_${Date.now()}_${idx}`,
        tool: 'completeTask',
        args: { taskTitle, date },
        requiresConfirmation: false,
        summary: `Mark "${taskTitle}" as completed${date ? ` on ${date}` : ''}`,
      };
    }
    case 'reopenTask': {
      const taskTitle = str(parsed.taskTitle, 160);
      if (!taskTitle) return null;
      const date = DATE_RE.test(str(parsed.date, 10)) ? str(parsed.date, 10) : '';
      return {
        id: raw.id || `act_${Date.now()}_${idx}`,
        tool: 'reopenTask',
        args: { taskTitle, date },
        requiresConfirmation: false,
        summary: `Reopen "${taskTitle}" as pending`,
      };
    }
    case 'moveTaskToDate': {
      const taskTitle = str(parsed.taskTitle, 160);
      const targetDate = str(parsed.targetDate, 10);
      if (!taskTitle || !DATE_RE.test(targetDate)) return null;
      return {
        id: raw.id || `act_${Date.now()}_${idx}`,
        tool: 'moveTaskToDate',
        args: { taskTitle, targetDate },
        requiresConfirmation: true,
        summary: `Move "${taskTitle}" to ${targetDate}`,
      };
    }
    case 'addSubtask': {
      const taskTitle = str(parsed.taskTitle, 160);
      const subtaskTitle = str(parsed.subtaskTitle, 160);
      if (!taskTitle || !subtaskTitle) return null;
      return {
        id: raw.id || `act_${Date.now()}_${idx}`,
        tool: 'addSubtask',
        args: { taskTitle, subtaskTitle },
        requiresConfirmation: false,
        summary: `Add subtask "${subtaskTitle}" to "${taskTitle}"`,
      };
    }
    case 'createTaskList': {
      const listName = str(parsed.name, 60);
      if (!listName) return null;
      const description = str(parsed.description, 240);
      return {
        id: raw.id || `act_${Date.now()}_${idx}`,
        tool: 'createTaskList',
        args: { name: listName, description },
        requiresConfirmation: false,
        summary: `Create list "${listName}"`,
      };
    }
    case 'createGoal': {
      const title = str(parsed.title, 140);
      if (!title) return null;
      const horizon =
        parsed.horizon === 'daily' ||
        parsed.horizon === 'weekly' ||
        parsed.horizon === 'yearly' ||
        parsed.horizon === 'long_term'
          ? parsed.horizon
          : 'monthly';
      const targetDate = DATE_RE.test(str(parsed.targetDate, 10)) ? str(parsed.targetDate, 10) : '';
      const priority =
        parsed.priority === 'High' || parsed.priority === 'Low' ? parsed.priority : 'Medium';
      return {
        id: raw.id || `act_${Date.now()}_${idx}`,
        tool: 'createGoal',
        args: { title, description: str(parsed.description, 500), horizon, targetDate, priority },
        requiresConfirmation: false,
        summary: `Create ${horizon} goal "${title}"`,
      };
    }
    case 'createNote': {
      const title = str(parsed.title, 140);
      const content = str(parsed.content, 2000);
      if (!title || !content) return null;
      const category =
        parsed.category === 'idea' ||
        parsed.category === 'study' ||
        parsed.category === 'project' ||
        parsed.category === 'link' ||
        parsed.category === 'reference'
          ? parsed.category
          : 'quick';
      return {
        id: raw.id || `act_${Date.now()}_${idx}`,
        tool: 'createNote',
        args: { title, content, category },
        requiresConfirmation: false,
        summary: `Save note "${title}" in Knowledge Vault`,
      };
    }
    case 'deleteTask': {
      const taskTitle = str(parsed.taskTitle, 160);
      if (!taskTitle) return null;
      return {
        id: raw.id || `act_${Date.now()}_${idx}`,
        tool: 'deleteTask',
        args: { taskTitle },
        requiresConfirmation: true,
        summary: `Move "${taskTitle}" to Recently Deleted (requires confirmation)`,
      };
    }
    default:
      return null;
  }
}

async function callNemotron(
  messages: NemotronMessage[],
  options: {
    maxTokens?: number;
    temperature?: number;
    enableTools?: boolean;
  } = {}
): Promise<{ content: string; model: string; toolCalls: RawToolCall[] }> {
  const apiKey = getNvidiaApiKey();
  if (!apiKey) {
    throw Object.assign(new Error('NVIDIA_API_KEY is not configured in server environment variables.'), {
      statusCode: 503,
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 38000);

  try {
    const payload: Record<string, unknown> = {
      model: NVIDIA_MODEL,
      messages,
      max_tokens: options.maxTokens ?? 750,
      temperature: options.temperature ?? 0.55,
    };

    if (options.enableTools) {
      payload.tools = AGENT_TOOLS;
      payload.tool_choice = 'auto';
    }

    const response = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = (await response.json().catch(() => ({}))) as {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: RawToolCall[];
        };
      }>;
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

    const msg = data.choices?.[0]?.message;
    const content = (msg?.content || '').trim();
    const toolCalls = Array.isArray(msg?.tool_calls) ? msg!.tool_calls : [];

    if (!content && toolCalls.length === 0) {
      throw Object.assign(new Error('NVIDIA Nemotron returned an empty response.'), { statusCode: 502 });
    }

    return { content, model: NVIDIA_MODEL, toolCalls };
  } finally {
    clearTimeout(timeout);
  }
}

function getPersonalityInstruction(style: string): string {
  switch (style) {
    case 'strict_discipline':
      return 'Speak like a sharp, honest Strict Discipline Coach in natural Hinglish. Zero sugarcoating, clear priorities, accountability focused.';
    case 'encouraging':
      return 'Speak like a warm, supportive Friendly Assistant in natural Hinglish or English (mirror the user language).';
    case 'direct':
      return 'Speak like a crisp Professional Productivity Advisor — structured, calm, brief, practical.';
    case 'hinglish_coach':
    default:
      return 'Speak like a supportive, practical personal coach in natural Hinglish (mix of simple Hindi and English, e.g. "Good Morning! Aaj ek fresh start hai...").';
  }
}

function buildSystemPrompt(mode: string, style: string, taskContext: string): string {
  const modeTaskMap: Record<string, string> = {
    greeting:
      'Write a short, energizing personalized greeting (2–3 sentences) referencing today\'s real scheduled task count, yesterday\'s progress if present, and one practical first focus move.',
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
      'Write ONE short, natural, non-repetitive celebrating sentence (max 22 words) praising the exact task the user just completed and nudging softly toward the next step.',
    journal_summary:
      'Write a concise, warm reflection summary (3–4 lines) synthesizing the user\'s three evening journal answers alongside today\'s actual task count.',
    chat:
      'Answer naturally as a personal Life OS assistant using ONLY the real Firestore records provided. If the user asks you to create, complete, reopen, move, add subtask, create goal, save note, create list, or delete a task, call the appropriate tool with accurate arguments.',
  };

  return [
    'You are the private AI companion inside Cadence (My Life OS), a single-owner personal productivity app.',
    getPersonalityInstruction(style),
    modeTaskMap[mode] || modeTaskMap.chat,
    'STRICT RULES:',
    '- Base EVERY statement strictly on the real Firestore records provided below.',
    '- NEVER invent tasks, dates, journal answers, or completion counts.',
    '- When performing or proposing an action, use tool calls strictly with exact YYYY-MM-DD dates.',
    '- Never pretend a deletion happened without user confirmation.',
    '- Keep replies clean, human, and readable without robotic markdown clutter.',
    '',
    'REAL WORKSPACE CONTEXT (read-only snapshot):',
    taskContext || 'No task records provided.',
  ].join('\n');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, model: NVIDIA_MODEL });
  });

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

  app.post('/api/ai/test', requireOwnerAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.decodedUser!.uid;
    if (!getNvidiaApiKey()) {
      res.status(503).json({
        ok: false,
        configured: false,
        model: NVIDIA_MODEL,
        error:
          'NVIDIA_API_KEY is missing. Add NVIDIA_API_KEY in AI Studio Settings → Secrets (or a local .env file on the server) and restart.',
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
        { maxTokens: 40, temperature: 0.1 }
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

  // Main Nemotron chat + optional agent tool calling
  app.post('/api/ai/chat', requireOwnerAuth, async (req: AuthedRequest, res: Response) => {
    const uid = req.decodedUser!.uid;
    if (!getNvidiaApiKey()) {
      res.status(503).json({
        configured: false,
        model: NVIDIA_MODEL,
        error:
          'NVIDIA_API_KEY is not configured on the backend server. Add your key in Settings → Secrets as NVIDIA_API_KEY (or in server .env).',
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
      enableTools?: boolean;
      history?: Array<{ role?: string; content?: string }>;
    };

    const mode = typeof body.mode === 'string' ? body.mode.slice(0, 40) : 'chat';
    const userMessage = typeof body.message === 'string' ? body.message.trim().slice(0, 2500) : '';
    const taskContext = typeof body.context === 'string' ? body.context.slice(0, 14000) : '';
    const motivationStyle =
      typeof body.motivationStyle === 'string' ? body.motivationStyle.slice(0, 40) : 'hinglish_coach';
    const enableTools = Boolean(body.enableTools && mode === 'chat');

    const messages: NemotronMessage[] = [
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
      content: userMessage || `Please generate my ${mode.replace(/_/g, ' ')} based on my real records.`,
    });

    try {
      const result = await callNemotron(messages, {
        maxTokens: mode === 'greeting' || mode === 'completion_boost' ? 200 : 850,
        temperature: mode === 'completion_boost' ? 0.7 : 0.55,
        enableTools,
      });

      const actions = enableTools
        ? result.toolCalls
            .map((tc, idx) => sanitizeToolProposal(tc, idx))
            .filter((x): x is NonNullable<typeof x> => x !== null)
        : [];

      const usageToday = incrementUsage(uid);
      const reply =
        result.content ||
        (actions.length > 0
          ? `Main ne ${actions.length} action${actions.length === 1 ? '' : 's'} prepare kar diya hai.`
          : 'Done.');

      res.json({
        reply,
        model: result.model,
        actions,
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
    console.log(`Cadence Life OS server running on http://localhost:${PORT} (AI model: ${NVIDIA_MODEL})`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
