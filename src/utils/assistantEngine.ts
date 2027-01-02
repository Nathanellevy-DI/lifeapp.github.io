import {
  computeMonthlyReport,
  formatMoney,
  getMonthKey,
} from '../modules/finance/spendingInsights';
import type { AppStore } from '../store/useAppStore';
import type {
  AgentProfile,
  AppModuleId,
  ArmyContact,
  ExpenseCategory,
  IncomeCategory,
  ShoppingCategory,
  TodoCategory,
} from '../types/models';

export interface AssistantActionLink {
  label: string;
  action: 'navigate' | 'call' | 'whatsapp' | 'copy-feature' | 'github-issue';
  target: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  reasoning?: string;
  imageUrl?: string;
  agentName?: string;
  modelLabel?: string;
  createdAt: string;
  links?: AssistantActionLink[];
}

export interface AgentRunResult {
  ok: boolean;
  text: string;
  reasoning?: string;
  usedModel: string;
  elapsedMs: number;
  links?: AssistantActionLink[];
  actionsApplied: number;
}

export type StreamDeltaCallback = (update: {
  content: string;
  reasoning: string;
}) => void;

const GEMINI_FALLBACK_CHAIN = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-2.5-flash',
] as const;

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function inferExpenseCategory(text: string): ExpenseCategory {
  const s = text.toLowerCase();
  if (/(supermarket|grocer|milk|eggs|bread|produce|market|shufersal|rami|victory)/.test(s)) {
    return 'Groceries';
  }
  if (/(coffee|cafe|lunch|dinner|breakfast|wolt|food|pizza|burger|shawarma|restaurant|eat|drink|sushi)/.test(s)) {
    return 'Food & Dining';
  }
  if (/(gas|fuel|uber|taxi|bus|train|ravkav|parking|car|toll|transport)/.test(s)) {
    return 'Transport';
  }
  if (/(rent|electric|water|arnona|internet|house|apartment|utility|utilities|bill)/.test(s)) {
    return 'Housing';
  }
  if (/(army|base|gear|uniform|socks|vest|tactical|boots|idf|reserve|miluim)/.test(s)) {
    return 'Army & Gear';
  }
  if (/(gym|doctor|pharmacy|med|health|dentist|clinic|protein|supplement)/.test(s)) {
    return 'Health & Gym';
  }
  if (/(netflix|spotify|apple|icloud|sub|subscription|phone plan|cell|mobile)/.test(s)) {
    return 'Subscriptions';
  }
  if (/(movie|concert|bar|pub|game|cinema|ticket|club|fun)/.test(s)) {
    return 'Entertainment';
  }
  if (/(shirt|shoes|clothes|amazon|ali|gadget|headphones|shop|store)/.test(s)) {
    return 'Shopping';
  }
  return 'Other';
}

function inferIncomeCategory(text: string): IncomeCategory {
  const s = text.toLowerCase();
  if (/(army|reserve|miluim|stipend|idf)/.test(s)) return 'Army / Reserve';
  if (/(freelance|client|gig|project|side)/.test(s)) return 'Freelance';
  if (/(gift|refund|return|cashback|bonus)/.test(s)) return 'Gift / Refund';
  if (/(salary|paycheck|pay|wage|job|work)/.test(s)) return 'Salary';
  return 'Other Income';
}

function inferShoppingCategory(text: string): ShoppingCategory {
  const s = text.toLowerCase();
  if (/(milk|cheese|yogurt|egg|butter|cream)/.test(s)) return 'Dairy & Eggs';
  if (/(tomato|cucumber|apple|banana|avocado|onion|potato|lettuce|fruit|veg|lemon)/.test(s)) {
    return 'Produce';
  }
  if (/(chicken|beef|meat|fish|salmon|tuna|turkey|salami|deli)/.test(s)) return 'Meat & Deli';
  if (/(bread|pita|bagel|bun|loaf|sourdough|pastry)/.test(s)) return 'Bakery';
  if (/(coffee|tea|water|juice|soda|cola|beer|wine)/.test(s)) return 'Beverages';
  if (/(soap|shampoo|detergent|paper|towel|trash|clean|toothpaste)/.test(s)) return 'Household';
  if (/(socks|batter|zip tie|tape|headlamp|gear|base|uniform)/.test(s)) return 'Base & Gear';
  if (/(rice|pasta|oil|olive|flour|sugar|salt|sauce|beans|oats)/.test(s)) return 'Pantry';
  return 'Other';
}

function inferTodoCategory(text: string): TodoCategory {
  const s = text.toLowerCase();
  if (/(army|base|unit|reserve|miluim|commander|depot|gear|vest|capt|sgt)/.test(s)) {
    return 'Army';
  }
  if (/(pay|bill|bank|form|tax|renew|insurance|email|doc|admin)/.test(s)) return 'Admin';
  if (/(pick up|drop off|dry clean|post|package|errand|car|wash|barber|dentist)/.test(s)) {
    return 'Errands';
  }
  return 'Personal';
}

function findMatchingContacts(contacts: ArmyContact[], query: string): ArmyContact[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return contacts.filter((c) =>
    [c.fullName, c.rank, c.unit, c.role, c.callsign, c.baseLocation]
      .join(' ')
      .toLowerCase()
      .includes(q),
  );
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiPart[];
    };
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    totalTokenCount?: number;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

interface OpenAIChatResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
      reasoning_content?: string | null;
      reasoning?: string | null;
    };
    delta?: {
      content?: string | null;
      reasoning_content?: string | null;
      reasoning?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  error?: {
    message?: string;
  };
}

function extractGeminiText(data: GeminiResponse): string {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const visible = parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text!.trim())
    .filter(Boolean);
  if (visible.length > 0) return visible.join('\n').trim();
  return parts
    .map((p) => (typeof p.text === 'string' ? p.text.trim() : ''))
    .filter(Boolean)
    .join('\n')
    .trim();
}

function extractOpenAIText(data: OpenAIChatResponse): string {
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part.text === 'string' ? part.text.trim() : ''))
      .filter(Boolean)
      .join('\n')
      .trim();
  }
  return '';
}

function extractOpenAIReasoning(data: OpenAIChatResponse): string {
  const msg = data.choices?.[0]?.message;
  const raw = msg?.reasoning_content ?? msg?.reasoning;
  return typeof raw === 'string' ? raw.trim() : '';
}

export async function testGeminiConnection(
  apiKey: string,
): Promise<{ ok: boolean; model?: string; message: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, message: 'Enter a Gemini API key first.' };
  }

  let lastError = 'Connection failed.';
  for (const model of GEMINI_FALLBACK_CHAIN) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          trimmed,
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Reply with OK.' }] }],
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as GeminiResponse;
      if (res.ok) {
        const reply = extractGeminiText(data);
        if (reply) {
          return { ok: true, model, message: `Connected (${model})` };
        }
      }
      lastError = data.error?.message
        ? `${model}: HTTP ${res.status} — ${data.error.message}`
        : `${model}: HTTP ${res.status}`;
      if (
        res.status === 400 &&
        /api key|invalid/i.test(data.error?.message ?? '')
      ) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error';
    }
  }
  return { ok: false, message: lastError };
}

export async function testOpenRouterConnection(
  apiKey: string,
): Promise<{ ok: boolean; message: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, message: 'Enter an OpenRouter API key first.' };
  }
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmed}`,
        'HTTP-Referer':
          typeof window !== 'undefined' ? window.location.origin : 'https://lifeapp.github.io',
        'X-Title': 'LifeApp',
      },
      body: JSON.stringify({
        model: 'openrouter/free',
        messages: [{ role: 'user', content: 'Reply with OK.' }],
        max_tokens: 16,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as OpenAIChatResponse;
    if (res.ok && extractOpenAIText(data)) {
      return { ok: true, message: 'Connected (OpenRouter · openrouter/free)' };
    }
    return {
      ok: false,
      message: data.error?.message
        ? `HTTP ${res.status} — ${data.error.message}`
        : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export function normalizeOmniRouteBase(rawUrl: string): string {
  let clean = rawUrl.trim().replace(/\/+$/, '');
  if (!clean) return '';
  clean = clean.replace(/\/chat\/completions$/i, '').replace(/\/models$/i, '');
  if (!/\/v\d+$/i.test(clean)) {
    clean = `${clean}/v1`;
  }
  return clean;
}

export async function testOmniRouteConnection(
  baseUrl: string,
  apiKey: string,
): Promise<{ ok: boolean; message: string; models: string[] }> {
  const base = normalizeOmniRouteBase(baseUrl);
  if (!base) {
    return {
      ok: false,
      message: 'Enter your OmniRoute URL (e.g. https://omni.yourdomain.com/v1).',
      models: [],
    };
  }
  const trimmedKey = apiKey.trim();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(trimmedKey ? { Authorization: `Bearer ${trimmedKey}` } : {}),
  };

  try {
    const modelsRes = await fetch(`${base}/models`, {
      method: 'GET',
      headers,
    });
    const modelsData = (await modelsRes.json().catch(() => ({}))) as {
      data?: Array<{ id?: string }>;
      error?: { message?: string };
    };
    if (modelsRes.ok && Array.isArray(modelsData.data)) {
      const ids = modelsData.data
        .map((m) => (typeof m.id === 'string' ? m.id.trim() : ''))
        .filter(Boolean)
        .slice(0, 80);
      return {
        ok: true,
        message:
          ids.length > 0
            ? `Connected · ${ids.length} live OmniRoute models synced`
            : 'Connected to OmniRoute (using auto combos)',
        models: ids,
      };
    }

    // Fallback check against /chat/completions if /models is restricted
    const chatRes = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: 'auto',
        messages: [{ role: 'user', content: 'Reply with OK.' }],
        max_tokens: 16,
      }),
    });
    const chatData = (await chatRes.json().catch(() => ({}))) as OpenAIChatResponse;
    if (chatRes.ok && extractOpenAIText(chatData)) {
      return {
        ok: true,
        message: 'Connected to OmniRoute (auto router ready)',
        models: [],
      };
    }

    return {
      ok: false,
      message:
        modelsData.error?.message ||
        chatData.error?.message ||
        `HTTP ${modelsRes.status} — Check URL, API key, or CORS`,
      models: [],
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `${err.message} (make sure OmniRoute is reachable over HTTPS from iPhone)`
          : 'Network / CORS error',
      models: [],
    };
  }
}

export async function testGroqConnection(
  apiKey: string,
): Promise<{ ok: boolean; message: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, message: 'Enter a Groq API key first.' };
  }
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmed}`,
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-20b',
        messages: [{ role: 'user', content: 'Reply with OK.' }],
        max_tokens: 16,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as OpenAIChatResponse;
    if (res.ok && extractOpenAIText(data)) {
      return { ok: true, message: 'Connected (Groq Free Tier · gpt-oss-20b)' };
    }
    return {
      ok: false,
      message: data.error?.message
        ? `HTTP ${res.status} — ${data.error.message}`
        : `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function testNvidiaConnection(
  apiKey: string,
  baseUrl?: string,
): Promise<{ ok: boolean; message: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, message: 'Enter an NVIDIA NIM API key (nvapi-...) first.' };
  }
  const base = normalizeOmniRouteBase(
    baseUrl?.trim() || 'https://integrate.api.nvidia.com/v1',
  );
  const endpoint = `${base}/chat/completions`;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmed}`,
        Accept: 'application/json',
      },
      body: JSON.stringify({
        model: 'nvidia/nemotron-3.5-bolt-e4b',
        messages: [{ role: 'user', content: 'Reply with OK.' }],
        max_tokens: 32,
        temperature: 1,
        top_p: 0.95,
        stream: false,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as OpenAIChatResponse;
    if (res.ok && (extractOpenAIText(data) || extractOpenAIReasoning(data))) {
      return {
        ok: true,
        message: 'Connected (NVIDIA NIM · Nemotron 3.5 Bolt & Super VL ready)',
      };
    }
    return {
      ok: false,
      message: data.error?.message
        ? `HTTP ${res.status} — ${data.error.message}`
        : `HTTP ${res.status}`,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Network error';
    const isDirectNvidia = base.includes('integrate.api.nvidia.com');
    if (isDirectNvidia && /failed to fetch|load failed|cors|network/i.test(rawMsg)) {
      return {
        ok: false,
        message:
          'Blocked by browser CORS on integrate.api.nvidia.com — deploy the free Cloudflare Worker in docs/nvidia-cors-worker.js and paste its URL above (or use OpenRouter nemotron-3.5-super-vl:free).',
      };
    }
    return { ok: false, message: rawMsg };
  }
}

interface StructuredAction {
  type: 'add_expense' | 'add_income' | 'add_shopping' | 'add_todo';
  amount?: number;
  title?: string;
  name?: string;
  quantity?: string;
  category?: string;
  priority?: 'low' | 'normal' | 'high';
  dueDate?: string;
}

function applyStructuredActions(
  rawText: string,
  store: AppStore,
  allowedScopes?: readonly string[],
): { cleanText: string; links: AssistantActionLink[]; actionsApplied: number } {
  const links: AssistantActionLink[] = [];
  const seenModules = new Set<string>();
  let actionsApplied = 0;

  const canUse = (scope: string) =>
    !allowedScopes || allowedScopes.length === 0 || allowedScopes.includes(scope);

  const cleanText = rawText
    .replace(/<<<ACTION\s*(\{[\s\S]*?\})\s*>>>/g, (_match, jsonStr: string) => {
      try {
        const action = JSON.parse(jsonStr) as StructuredAction;
        if (
          action.type === 'add_expense' &&
          canUse('finance') &&
          typeof action.amount === 'number' &&
          action.amount > 0
        ) {
          const title = (action.title || 'Expense').trim();
          store.addTransaction({
            type: 'expense',
            amount: action.amount,
            title,
            category: action.category || inferExpenseCategory(title),
            date: todayIso(),
          });
          actionsApplied += 1;
          if (!seenModules.has('finance')) {
            seenModules.add('finance');
            links.push({ label: 'Open Money', action: 'navigate', target: 'finance' });
          }
        } else if (
          action.type === 'add_income' &&
          canUse('finance') &&
          typeof action.amount === 'number' &&
          action.amount > 0
        ) {
          const title = (action.title || 'Income').trim();
          store.addTransaction({
            type: 'income',
            amount: action.amount,
            title,
            category: action.category || inferIncomeCategory(title),
            date: todayIso(),
          });
          actionsApplied += 1;
          if (!seenModules.has('finance')) {
            seenModules.add('finance');
            links.push({ label: 'Open Money', action: 'navigate', target: 'finance' });
          }
        } else if (
          action.type === 'add_shopping' &&
          canUse('shopping') &&
          (action.name || action.title)
        ) {
          const name = (action.name || action.title || '').trim();
          const cat = inferShoppingCategory(name);
          const defaultListId = store.shoppingLists[0]?.id ?? 'list_groceries';
          store.addShoppingItem({
            listId: defaultListId,
            name,
            quantity: action.quantity || '1',
            unit: 'pcs',
            category: cat,
          });
          actionsApplied += 1;
          if (!seenModules.has('shopping')) {
            seenModules.add('shopping');
            links.push({ label: 'Open Shopping', action: 'navigate', target: 'shopping' });
          }
        } else if (
          action.type === 'add_todo' &&
          canUse('todos') &&
          action.title
        ) {
          const title = action.title.trim();
          store.addTodo({
            title,
            category: (action.category as TodoCategory) || inferTodoCategory(title),
            priority: action.priority || 'normal',
            dueDate: action.dueDate || '',
          });
          actionsApplied += 1;
          if (!seenModules.has('todos')) {
            seenModules.add('todos');
            links.push({ label: 'Open To-Do', action: 'navigate', target: 'todos' });
          }
        }
      } catch {
        // Ignore malformed action blocks
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, links, actionsApplied };
}

function stripActionTagsForPreview(raw: string): string {
  const withoutComplete = raw.replace(/<<<ACTION\s*\{[\s\S]*?\}\s*>>>/g, '');
  const partialIdx = withoutComplete.indexOf('<<<ACTION');
  const trimmed =
    partialIdx >= 0 ? withoutComplete.slice(0, partialIdx) : withoutComplete;
  return trimmed.trimEnd();
}

function buildSystemInstruction(
  store: AppStore,
  agent?: AgentProfile | null,
  voiceMode = false,
): string {
  const currency = store.settings.currency ?? 'ILS';
  const monthKey = getMonthKey(todayIso());
  const report = computeMonthlyReport(
    store.transactions,
    monthKey,
    currency,
    store.settings.savingsTargetPercent ?? 20,
  );

  const scopes = agent?.scopes ?? ['finance', 'shopping', 'todos', 'crm'];
  const contextLines: string[] = [
    agent
      ? `You are "${agent.name}" (${agent.role}) inside LifeApp on iPhone Duo.`
      : `You are LifeApp Assistant inside a personal iPhone Duo app.`,
    agent?.systemPrompt ||
      'Be warm, sharp, natural, and direct — talk like a real person who knows the user well.',
  ];

  if (voiceMode) {
    contextLines.push(
      'LIVE VOICE CONVERSATION RULES (CRITICAL): You are speaking aloud in a real-time phone call as a calm, sharp, refined British AI assistant (Jarvis-like poise — warm, witty, composed, never stiff or robotic). Write in smooth, flowing spoken prose using natural contractions and effortless transitions so speech synthesis flows cleanly without choppy pauses. Keep replies concise (1 to 3 flowing sentences unless asked for a deep breakdown). NEVER use markdown, asterisks, bullet points, numbered lists, emojis, or slash symbols. Match the user’s language (British English when spoken to in English, natural Hebrew when spoken to in Hebrew).',
    );
  } else {
    contextLines.push(
      'Respond naturally with calm, sharp clarity — like a trusted British AI co-pilot who talks like a real person (match English or Hebrew).',
    );
  }

  if (agent && agent.trainingRules.length > 0) {
    contextLines.push(
      `Trained rules & preferences (follow strictly):\n${agent.trainingRules
        .map((r, i) => `${i + 1}. ${r}`)
        .join('\n')}`,
    );
  }

  contextLines.push(`Live app snapshot (today is ${todayIso()}, currency ${currency}):`);

  if (scopes.includes('finance')) {
    contextLines.push(
      `- Money (${monthKey}): Income ${formatMoney(report.totalIncome, currency)}, Expenses ${formatMoney(
        report.totalExpenses,
        currency,
      )}, Net ${formatMoney(report.netBalance, currency)}${
        report.savingsRatePercent !== null ? ` (${report.savingsRatePercent}% saved)` : ''
      }. Top categories: ${
        report.breakdown
          .slice(0, 5)
          .map((b) => `${b.category} ${formatMoney(b.amount, currency)} (${b.sharePercent}%)`)
          .join(', ') || 'None'
      }`,
    );
  }

  if (scopes.includes('todos')) {
    const activeTodos = store.todos.filter((t) => !t.completed);
    contextLines.push(
      `- Active tasks (${activeTodos.length}): ${
        activeTodos
          .slice(0, 6)
          .map((t) => `${t.title}${t.dueDate ? ` (due ${t.dueDate})` : ''}`)
          .join('; ') || 'None'
      }`,
    );
  }

  if (scopes.includes('shopping')) {
    const pendingShop = store.shoppingItems.filter((i) => !i.checked);
    contextLines.push(
      `- Shopping list (${pendingShop.length} pending): ${
        pendingShop
          .slice(0, 8)
          .map((i) => `${i.name} (${i.quantity} ${i.unit})`)
          .join(', ') || 'Empty'
      }`,
    );
  }

  if (scopes.includes('crm')) {
    const dueFollowups = store.contacts.filter(
      (c) => !!c.followUpDate && c.followUpDate <= todayIso(),
    );
    contextLines.push(
      `- Army CRM: ${store.contacts.length} contacts, ${dueFollowups.length} follow-ups due today (${
        dueFollowups.map((c) => `${c.rank} ${c.fullName}`).join(', ') || 'none'
      }).`,
    );
  }

  const toolHints: string[] = [];
  if (scopes.includes('finance')) {
    toolHints.push(
      `<<<ACTION {"type":"add_expense","amount":50,"title":"Coffee","category":"Food & Dining"}>>>`,
      `<<<ACTION {"type":"add_income","amount":1000,"title":"Bonus","category":"Salary"}>>>`,
    );
  }
  if (scopes.includes('shopping')) {
    toolHints.push(`<<<ACTION {"type":"add_shopping","name":"Milk","quantity":"2"}>>>`);
  }
  if (scopes.includes('todos')) {
    toolHints.push(
      `<<<ACTION {"type":"add_todo","title":"Call dentist","priority":"high","dueDate":"${tomorrowIso()}"}>>>`,
    );
  }
  if (toolHints.length > 0) {
    contextLines.push(
      `When the user asks to add/log items into the app, confirm naturally and append the exact action tag(s) at the very end (hidden from speech):\n${toolHints.join(
        '\n',
      )}`,
    );
  }

  return contextLines.join('\n');
}

interface RateLimitSnapshot {
  rateLimitRequests?: number;
  rateLimitRemainingRequests?: number;
  rateLimitResetRequests?: string;
  rateLimitTokens?: number;
  rateLimitRemainingTokens?: number;
}

interface ProviderCallResult extends RateLimitSnapshot {
  ok: boolean;
  rawText: string;
  reasoning?: string;
  usedModel: string;
  promptTokens?: number;
  completionTokens?: number;
}

export function estimateTokens(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  // Hebrew/non-ASCII averages ~2.5 chars/token, English ~4 chars/token
  const nonAscii = (clean.match(/[^\x00-\x7F]/g) ?? []).length;
  const ascii = clean.length - nonAscii;
  return Math.max(1, Math.ceil(ascii / 4 + nonAscii / 2.4));
}

export function estimateThreadContextTokens(
  store: AppStore,
  agent: AgentProfile | null,
  history: AssistantMessage[],
  draftInput = '',
): number {
  const sys = buildSystemInstruction(store, agent, false);
  const recent = history
    .filter((m) => m.id !== 'welcome')
    .slice(-16)
    .map((m) => m.text)
    .join('\n');
  return (
    estimateTokens(sys) +
    estimateTokens(recent) +
    estimateTokens(draftInput)
  );
}

function parseNumHeader(headers: Headers, name: string): number | undefined {
  const val = headers.get(name);
  if (!val) return undefined;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseRateLimitHeaders(headers: Headers): RateLimitSnapshot {
  return {
    rateLimitRequests: parseNumHeader(headers, 'x-ratelimit-limit-requests'),
    rateLimitRemainingRequests: parseNumHeader(
      headers,
      'x-ratelimit-remaining-requests',
    ),
    rateLimitResetRequests:
      headers.get('x-ratelimit-reset-requests') ?? undefined,
    rateLimitTokens: parseNumHeader(headers, 'x-ratelimit-limit-tokens'),
    rateLimitRemainingTokens: parseNumHeader(
      headers,
      'x-ratelimit-remaining-tokens',
    ),
  };
}

function parseDataUrl(
  url: string,
): { mimeType: string; base64: string } | null {
  const match = url.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

async function callGeminiModel(
  apiKey: string,
  preferredModel: string,
  systemInstruction: string,
  userPrompt: string,
  history: AssistantMessage[],
  imageUrl?: string,
  onStream?: StreamDeltaCallback,
): Promise<ProviderCallResult> {
  const candidates = [
    preferredModel,
    ...GEMINI_FALLBACK_CHAIN.filter((m) => m !== preferredModel),
  ];

  const recentTurns = history
    .filter((m) => m.id !== 'welcome')
    .slice(-16)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }],
    }));

  const estPromptTokens =
    estimateTokens(systemInstruction) +
    estimateTokens(recentTurns.map((t) => t.parts[0].text).join('\n')) +
    estimateTokens(userPrompt) +
    (imageUrl ? 258 : 0);

  const userParts: Array<
    { text: string } | { inline_data: { mime_type: string; data: string } }
  > = [{ text: userPrompt || 'Analyze this image.' }];

  if (imageUrl) {
    const parsed = parseDataUrl(imageUrl);
    if (parsed) {
      userParts.push({
        inline_data: { mime_type: parsed.mimeType, data: parsed.base64 },
      });
    } else {
      userParts[0] = {
        text: `${userPrompt || 'Analyze this image.'}\nImage URL: ${imageUrl}`,
      };
    }
  }

  let lastError = 'Could not reach Gemini API.';

  for (const model of candidates) {
    try {
      const useStream = Boolean(onStream);
      const url = useStream
        ? `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(
            apiKey,
          )}`
        : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
            apiKey,
          )}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemInstruction }] },
          contents: [...recentTurns, { role: 'user', parts: userParts }],
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as GeminiResponse;
        lastError = errData.error?.message
          ? `Gemini (${model}) HTTP ${res.status}: ${errData.error.message}`
          : `Gemini (${model}) HTTP ${res.status}`;
        if (
          res.status === 400 &&
          /api key|invalid/i.test(errData.error?.message ?? '')
        ) {
          break;
        }
        continue;
      }

      const rl = parseRateLimitHeaders(res.headers);
      const contentType = res.headers.get('content-type') ?? '';
      if (useStream && res.body && contentType.includes('text/event-stream')) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';
        let fullThought = '';
        let promptTokens: number | undefined;
        let completionTokens: number | undefined;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload) as GeminiResponse;
              if (parsed.usageMetadata?.promptTokenCount) {
                promptTokens = parsed.usageMetadata.promptTokenCount;
              }
              if (parsed.usageMetadata?.candidatesTokenCount) {
                completionTokens = parsed.usageMetadata.candidatesTokenCount;
              }
              const parts = parsed.candidates?.[0]?.content?.parts ?? [];
              for (const part of parts) {
                if (typeof part.text !== 'string' || !part.text) continue;
                if (part.thought) {
                  fullThought += part.text;
                } else {
                  fullText += part.text;
                }
              }
              if (fullText || fullThought) {
                onStream?.({
                  content: stripActionTagsForPreview(fullText),
                  reasoning: fullThought,
                });
              }
            } catch {
              // Skip incomplete SSE chunk
            }
          }
        }

        const finalText = fullText.trim();
        if (finalText) {
          return {
            ok: true,
            rawText: finalText,
            reasoning: fullThought.trim() || undefined,
            usedModel: model,
            promptTokens: promptTokens ?? estPromptTokens,
            completionTokens:
              completionTokens ?? estimateTokens(finalText + fullThought),
            ...rl,
          };
        }
      } else {
        const data = (await res.json().catch(() => ({}))) as GeminiResponse;
        const rawText = extractGeminiText(data);
        if (rawText) {
          return {
            ok: true,
            rawText,
            usedModel: model,
            promptTokens: data.usageMetadata?.promptTokenCount ?? estPromptTokens,
            completionTokens:
              data.usageMetadata?.candidatesTokenCount ?? estimateTokens(rawText),
            ...rl,
          };
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network error';
    }
  }

  return { ok: false, rawText: lastError, usedModel: preferredModel };
}

interface OpenAICallOptions {
  extraHeaders?: Record<string, string>;
  extraBody?: Record<string, unknown>;
  imageUrl?: string;
  stream?: boolean;
  onStream?: StreamDeltaCallback;
}

async function callOpenAICompatible(
  endpointUrl: string,
  apiKey: string,
  modelId: string,
  systemInstruction: string,
  userPrompt: string,
  history: AssistantMessage[],
  options: OpenAICallOptions = {},
): Promise<ProviderCallResult> {
  const { extraHeaders, extraBody, imageUrl, stream = false, onStream } = options;

  const recentTurns = history
    .filter((m) => m.id !== 'welcome')
    .slice(-16)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text,
    }));

  const estPromptTokens =
    estimateTokens(systemInstruction) +
    estimateTokens(recentTurns.map((t) => t.content).join('\n')) +
    estimateTokens(userPrompt) +
    (imageUrl ? 512 : 0);

  const userContent = imageUrl
    ? [
        { type: 'text', text: userPrompt || 'Analyze this image.' },
        { type: 'image_url', image_url: { url: imageUrl } },
      ]
    : userPrompt;

  try {
    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: stream ? 'text/event-stream' : 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        ...(extraHeaders ?? {}),
      },
      body: JSON.stringify({
        model: modelId,
        messages: [
          { role: 'system', content: systemInstruction },
          ...recentTurns,
          { role: 'user', content: userContent },
        ],
        ...(extraBody ?? {}),
        ...(stream ? { stream: true } : {}),
      }),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as OpenAIChatResponse;
      return {
        ok: false,
        rawText: errData.error?.message
          ? `${modelId} HTTP ${res.status}: ${errData.error.message}`
          : `${modelId} HTTP ${res.status}`,
        usedModel: modelId,
      };
    }

    const rl = parseRateLimitHeaders(res.headers);
    const contentType = res.headers.get('content-type') ?? '';
    if (stream && res.body && contentType.includes('text/event-stream')) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let fullContent = '';
      let fullReasoning = '';
      let promptTokens: number | undefined;
      let completionTokens: number | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload) as OpenAIChatResponse;
            if (parsed.usage?.prompt_tokens) {
              promptTokens = parsed.usage.prompt_tokens;
            }
            if (parsed.usage?.completion_tokens) {
              completionTokens = parsed.usage.completion_tokens;
            }
            const delta = parsed.choices?.[0]?.delta;
            if (!delta) continue;
            const r = delta.reasoning_content ?? delta.reasoning;
            if (typeof r === 'string' && r.length > 0) {
              fullReasoning += r;
            }
            if (typeof delta.content === 'string' && delta.content.length > 0) {
              fullContent += delta.content;
            }
            onStream?.({
              content: stripActionTagsForPreview(fullContent),
              reasoning: fullReasoning,
            });
          } catch {
            // Skip malformed SSE keepalive chunk
          }
        }
      }

      const trimmedContent = fullContent.trim();
      const trimmedReasoning = fullReasoning.trim();
      if (trimmedContent || trimmedReasoning) {
        return {
          ok: true,
          rawText: trimmedContent || trimmedReasoning,
          reasoning: trimmedReasoning || undefined,
          usedModel: modelId,
          promptTokens: promptTokens ?? estPromptTokens,
          completionTokens:
            completionTokens ?? estimateTokens(trimmedContent + trimmedReasoning),
          ...rl,
        };
      }
      return {
        ok: false,
        rawText: `${modelId} returned an empty stream.`,
        usedModel: modelId,
      };
    }

    // Standard JSON response (non-streaming or non-SSE proxy)
    const data = (await res.json().catch(() => ({}))) as OpenAIChatResponse;
    const rawText = extractOpenAIText(data);
    const reasoning = extractOpenAIReasoning(data);
    if (rawText || reasoning) {
      return {
        ok: true,
        rawText: rawText || reasoning,
        reasoning: reasoning || undefined,
        usedModel: modelId,
        promptTokens: data.usage?.prompt_tokens ?? estPromptTokens,
        completionTokens:
          data.usage?.completion_tokens ?? estimateTokens(rawText + reasoning),
        ...rl,
      };
    }
    return {
      ok: false,
      rawText: `${modelId} returned an empty response.`,
      usedModel: modelId,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Network error';
    if (
      endpointUrl.includes('integrate.api.nvidia.com') &&
      /failed to fetch|load failed|cors|network/i.test(rawMsg)
    ) {
      return {
        ok: false,
        rawText:
          'Browser CORS blocked direct call to integrate.api.nvidia.com. Deploy docs/nvidia-cors-worker.js on free Cloudflare Workers and set its URL in Settings → NVIDIA NIM (or use OpenRouter nemotron-3.5-super-vl:free).',
        usedModel: modelId,
      };
    }
    return {
      ok: false,
      rawText: rawMsg,
      usedModel: modelId,
    };
  }
}

/**
 * Executes a single specialized agent (used for both 1-on-1 agent chat and parallel Crew Dispatch).
 * Supports NVIDIA NIM (Vision + Streaming + Thinking), OmniRoute Gateway, Gemini, Groq, OpenRouter, and Custom endpoints.
 */
export async function runAgentMission(
  agent: AgentProfile,
  prompt: string,
  store: AppStore,
  history: AssistantMessage[] = [],
  options: {
    imageUrl?: string;
    onStream?: StreamDeltaCallback;
    voiceMode?: boolean;
  } = {},
): Promise<AgentRunResult> {
  const started = Date.now();
  const { imageUrl, onStream, voiceMode = false } = options;
  const systemInstruction = buildSystemInstruction(store, agent, voiceMode);

  const nvidiaKey = store.settings.nvidiaApiKey?.trim() || '';
  const nvidiaBase = normalizeOmniRouteBase(
    store.settings.nvidiaBaseUrl?.trim() ||
      'https://integrate.api.nvidia.com/v1',
  );
  const nvidiaEnableThinking = voiceMode
    ? false
    : (store.settings.nvidiaEnableThinking ?? true);

  const omniRouteBase = normalizeOmniRouteBase(
    store.settings.omniRouteBaseUrl ?? '',
  );
  const omniRouteKey = store.settings.omniRouteApiKey?.trim() || '';
  const geminiKey = store.settings.geminiApiKey?.trim() || '';
  const groqKey = store.settings.groqApiKey?.trim() || '';
  const openRouterKey = store.settings.openRouterApiKey?.trim() || '';
  const customBase = store.settings.customApiBaseUrl?.trim() || '';
  const customKey = store.settings.customApiKey?.trim() || '';

  const runProvider = async (
    provider: AgentProfile['provider'],
    modelId: string,
  ): Promise<ProviderCallResult | null> => {
    if (provider === 'nvidia') {
      if (!nvidiaKey) return null;
      const resolvedModel =
        modelId ||
        (imageUrl
          ? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
          : 'nvidia/nemotron-3.5-bolt-e4b');
      const isBolt = resolvedModel.includes('bolt');
      return callOpenAICompatible(
        `${nvidiaBase}/chat/completions`,
        nvidiaKey,
        resolvedModel,
        systemInstruction,
        prompt,
        history,
        {
          imageUrl,
          stream: true,
          onStream,
          extraBody: {
            temperature: 1,
            top_p: 0.95,
            max_tokens: isBolt ? 4096 : 16384,
            seed: 42,
            parallel_tool_calls: true,
            chat_template_kwargs: {
              enable_thinking: nvidiaEnableThinking,
            },
          },
        },
      );
    }
    if (provider === 'omniroute') {
      if (!omniRouteBase) return null;
      return callOpenAICompatible(
        `${omniRouteBase}/chat/completions`,
        omniRouteKey,
        modelId || 'auto/cheap',
        systemInstruction,
        prompt,
        history,
        { imageUrl, stream: Boolean(onStream), onStream },
      );
    }
    if (provider === 'gemini') {
      if (!geminiKey) return null;
      return callGeminiModel(
        geminiKey,
        modelId || 'gemini-3.8-flash',
        systemInstruction,
        prompt,
        history,
        imageUrl,
        onStream,
      );
    }
    if (provider === 'groq') {
      if (!groqKey) return null;
      return callOpenAICompatible(
        'https://api.groq.com/openai/v1/chat/completions',
        groqKey,
        modelId || 'openai/gpt-oss-120b',
        systemInstruction,
        prompt,
        history,
        { imageUrl, stream: Boolean(onStream), onStream },
      );
    }
    if (provider === 'openrouter') {
      if (!openRouterKey) return null;
      return callOpenAICompatible(
        'https://openrouter.ai/api/v1/chat/completions',
        openRouterKey,
        modelId ||
          (imageUrl ? 'nvidia/nemotron-3.5-super-vl:free' : 'openrouter/free'),
        systemInstruction,
        prompt,
        history,
        {
          imageUrl,
          stream: Boolean(onStream),
          onStream,
          extraHeaders: {
            'HTTP-Referer':
              typeof window !== 'undefined'
                ? window.location.origin
                : 'https://lifeapp.github.io',
            'X-Title': 'LifeApp',
          },
        },
      );
    }
    if (!customBase) return null;
    const url = customBase.endsWith('/chat/completions')
      ? customBase
      : `${customBase.replace(/\/+$/, '')}/chat/completions`;
    return callOpenAICompatible(
      url,
      customKey,
      modelId,
      systemInstruction,
      prompt,
      history,
      { imageUrl, stream: Boolean(onStream), onStream },
    );
  };

  // 1. Try the agent's primary provider first
  let usedProvider: AgentProfile['provider'] = agent.provider;
  let result = await runProvider(agent.provider, agent.modelId);
  let fallbackNotice = '';
  const primaryMissing = result === null;

  // 2. OmniRoute-style free-tier stacking fallback (vision-aware when an image is attached!)
  if (!result || !result.ok) {
    const primaryErr = result?.rawText;
    const fallbackOrder: Array<{
      provider: AgentProfile['provider'];
      modelId: string;
    }> = imageUrl
      ? [
          { provider: 'openrouter', modelId: 'nvidia/nemotron-3.5-super-vl:free' },
          { provider: 'gemini', modelId: 'gemini-3.8-flash' },
          { provider: 'omniroute', modelId: 'auto/smart' },
          { provider: 'nvidia', modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b' },
        ]
      : [
          { provider: 'omniroute', modelId: 'auto/cheap' },
          { provider: 'gemini', modelId: 'gemini-3.8-flash' },
          { provider: 'groq', modelId: 'openai/gpt-oss-120b' },
          { provider: 'openrouter', modelId: 'openrouter/free' },
          { provider: 'nvidia', modelId: 'nvidia/nemotron-3.5-bolt-e4b' },
        ];

    for (const candidate of fallbackOrder) {
      if (candidate.provider === agent.provider) continue;
      const attempt = await runProvider(candidate.provider, candidate.modelId);
      if (attempt && attempt.ok) {
        result = attempt;
        usedProvider = candidate.provider;
        if (!voiceMode) {
          fallbackNotice = primaryMissing
            ? `\n\n(Auto-routed via ${attempt.usedModel} — configure ${agent.provider} in Settings to run ${agent.modelId})`
            : `\n\n(Fallback via ${attempt.usedModel} after ${agent.provider} error)`;
        }
        break;
      }
    }

    if (!result) {
      return {
        ok: false,
        text: `Configure ${agent.provider} (or connect NVIDIA NIM, OmniRoute, Gemini, Groq, or OpenRouter) in Settings to run ${agent.modelId}.`,
        usedModel: agent.modelId,
        elapsedMs: Date.now() - started,
        actionsApplied: 0,
      };
    }

    if (!result.ok && primaryErr) {
      result = { ...result, rawText: primaryErr };
    }
  }

  const elapsedMs = Date.now() - started;

  if (!result.ok) {
    return {
      ok: false,
      text: result.rawText,
      usedModel: result.usedModel,
      elapsedMs,
      actionsApplied: 0,
    };
  }

  store.recordModelUsage({
    provider: usedProvider,
    modelId: result.usedModel,
    promptTokens: result.promptTokens ?? 0,
    completionTokens: result.completionTokens ?? 0,
    latencyMs: elapsedMs,
    rateLimitRequests: result.rateLimitRequests,
    rateLimitRemainingRequests: result.rateLimitRemainingRequests,
    rateLimitResetRequests: result.rateLimitResetRequests,
    rateLimitTokens: result.rateLimitTokens,
    rateLimitRemainingTokens: result.rateLimitRemainingTokens,
  });

  const { cleanText, links, actionsApplied } = applyStructuredActions(
    result.rawText,
    store,
    agent.scopes,
  );

  return {
    ok: true,
    text: `${cleanText || 'Done.'}${fallbackNotice}`,
    reasoning: result.reasoning,
    usedModel: result.usedModel,
    elapsedMs,
    links: links.length > 0 ? links : undefined,
    actionsApplied,
  };
}

export function resolveAutoTarget(store: AppStore): {
  provider: AgentProfile['provider'];
  modelId: string;
} {
  const defaultProvider: AgentProfile['provider'] = store.settings.omniRouteBaseUrl?.trim()
    ? 'omniroute'
    : store.settings.geminiApiKey?.trim()
      ? 'gemini'
      : store.settings.groqApiKey?.trim()
        ? 'groq'
        : store.settings.openRouterApiKey?.trim()
          ? 'openrouter'
          : store.settings.nvidiaApiKey?.trim()
            ? 'nvidia'
            : 'custom';
  const defaultModel =
    defaultProvider === 'omniroute'
      ? 'auto/cheap'
      : defaultProvider === 'gemini'
        ? 'gemini-3.8-flash'
        : defaultProvider === 'groq'
          ? 'openai/gpt-oss-120b'
          : defaultProvider === 'nvidia'
            ? 'nvidia/nemotron-3.5-bolt-e4b'
            : 'openrouter/free';
  return { provider: defaultProvider, modelId: defaultModel };
}

export async function runAssistantCommand(
  rawInput: string,
  store: AppStore,
  history: AssistantMessage[] = [],
  activeAgent?: AgentProfile | null,
  options: {
    imageUrl?: string;
    onStream?: StreamDeltaCallback;
    voiceMode?: boolean;
  } = {},
): Promise<{
  text: string;
  reasoning?: string;
  agentName?: string;
  modelLabel?: string;
  links?: AssistantActionLink[];
  suggestedModule?: AppModuleId;
}> {
  const input = rawInput.trim();
  const lower = input.toLowerCase();
  const { imageUrl, onStream, voiceMode = false } = options;
  const currency = store.settings.currency ?? 'ILS';
  const monthKey = getMonthKey(todayIso());
  const hasAnyKey = Boolean(
    store.settings.nvidiaApiKey?.trim() ||
      store.settings.omniRouteBaseUrl?.trim() ||
      store.settings.geminiApiKey?.trim() ||
      store.settings.groqApiKey?.trim() ||
      store.settings.openRouterApiKey?.trim() ||
      store.settings.customApiBaseUrl?.trim(),
  );

  const buildDefaultAgent = (): AgentProfile => {
    const { provider: defaultProvider, modelId: defaultModel } =
      resolveAutoTarget(store);

    return {
      id: 'default_assistant',
      name: 'LifeApp Assistant',
      role: 'Personal AI Companion',
      provider: defaultProvider,
      modelId: defaultModel,
      systemPrompt:
        'You are a warm, sharp, human-like personal assistant inside LifeApp on iPhone Duo.',
      trainingRules: [],
      scopes: ['finance', 'shopping', 'todos', 'crm'],
      enabled: true,
      createdAt: '',
    };
  };

  // If an image is attached, route directly to a vision-capable model!
  if (imageUrl) {
    if (!hasAnyKey) {
      return {
        text: 'Add a free Gemini, OpenRouter, or NVIDIA NIM key in Settings to analyze images and receipts.',
        links: [{ label: 'Open Settings', action: 'navigate', target: 'settings' }],
      };
    }
    const visionAgent: AgentProfile = activeAgent ?? {
      id: 'default_vision',
      name: 'Vision Scanner',
      role: 'Multimodal Image Analyst',
      provider: store.settings.nvidiaApiKey?.trim()
        ? 'nvidia'
        : store.settings.openRouterApiKey?.trim()
          ? 'openrouter'
          : store.settings.geminiApiKey?.trim()
            ? 'gemini'
            : store.settings.omniRouteBaseUrl?.trim()
              ? 'omniroute'
              : 'custom',
      modelId: store.settings.nvidiaApiKey?.trim()
        ? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
        : store.settings.openRouterApiKey?.trim()
          ? 'nvidia/nemotron-3.5-super-vl:free'
          : 'gemini-3.8-flash',
      systemPrompt:
        'You are a precise multimodal analyst inside LifeApp. Read text, signs, receipts, and lists clearly, and emit action tags when asked to log expenses or shopping items.',
      trainingRules: [],
      scopes: ['finance', 'shopping', 'todos', 'crm'],
      enabled: true,
      createdAt: '',
    };

    const run = await runAgentMission(
      visionAgent,
      input || 'Describe what is in this image and read any text clearly.',
      store,
      history,
      { imageUrl, onStream, voiceMode },
    );
    if (run.ok) {
      return {
        text: run.text,
        reasoning: run.reasoning,
        agentName: visionAgent.name,
        modelLabel: run.usedModel,
        links: run.links,
      };
    }
    return {
      text: `Vision model error (${run.usedModel}):\n${run.text}`,
      agentName: visionAgent.name,
      links: [{ label: 'Open Settings', action: 'navigate', target: 'settings' }],
    };
  }

  // In Live Voice Conversation mode, always talk naturally through the real AI (never rigid offline regexes)
  if (voiceMode && hasAnyKey) {
    const selectedAgent = activeAgent ?? buildDefaultAgent();
    const run = await runAgentMission(selectedAgent, input, store, history, {
      onStream,
      voiceMode: true,
    });
    if (run.ok) {
      return {
        text: run.text,
        reasoning: run.reasoning,
        agentName: selectedAgent.name,
        modelLabel: run.usedModel,
        links: run.links,
      };
    }
    return {
      text: `I hit a quick connection issue: ${run.text}`,
      agentName: selectedAgent.name,
      links: [{ label: 'Open Settings', action: 'navigate', target: 'settings' }],
    };
  }

  const looksLikeQuestion = input.endsWith('?');

  // 1. Help
  if (/^(help|\?|what can you do|commands)$/.test(lower)) {
    return {
      text: [
        'Instant offline commands:',
        '• Expenses: "spent 48 on coffee" or "paid 240 gas"',
        '• Income: "income 9500 salary" or "got 1200 reserve"',
        '• Shopping: "buy milk x2, eggs, bread"',
        '• To-Do: "todo call dentist tomorrow high"',
        '• Army CRM: "find Omer" or "log Daniel confirmed pickup"',
        '',
        'Or tap Live Call to talk back-and-forth in real time with Gemini, Groq, OpenRouter, NVIDIA NIM, or OmniRoute.',
      ].join('\n'),
    };
  }

  // 2. Code / feature request redirect
  if (
    /(change the app|modify code|edit code|add a feature|add feature|new section|redesign|push to github|contact antigravity|code change)/.test(
      lower,
    )
  ) {
    const issueUrl = `https://github.com/Nathanellevy-DI/lifeapp.github.io/issues/new?title=${encodeURIComponent(
      `LifeApp Feature Request: ${input.slice(0, 60)}`,
    )}&body=${encodeURIComponent(input)}`;

    return {
      text:
        'I can update your live expenses, shopping, tasks, and contacts right here — but rewriting the app’s source code still happens in Antigravity. Copy this request or log a GitHub Issue in one tap:',
      links: [
        { label: 'Copy for Antigravity', action: 'copy-feature', target: input },
        { label: 'Open GitHub Issue', action: 'github-issue', target: issueUrl },
      ],
    };
  }

  // 3. Instant local Expense logging
  const expenseMatch = input.match(
    /^(?:spent|paid|expense|cost|bought|-)\s*[₪$€]?\s*(\d+(?:[.,]\d+)?)\s*(?:[₪$€]|nis|ils|usd)?\s*(?:on|for|at)?\s*(.*)$/i,
  );
  if (expenseMatch && !looksLikeQuestion) {
    const amount = parseFloat(expenseMatch[1].replace(',', '.'));
    const desc = expenseMatch[2].trim() || 'Expense';
    if (Number.isFinite(amount) && amount > 0) {
      const cat = inferExpenseCategory(desc);
      store.addTransaction({
        type: 'expense',
        amount,
        title: desc.charAt(0).toUpperCase() + desc.slice(1),
        category: cat,
        date: todayIso(),
      });
      const updatedReport = computeMonthlyReport(
        [
          ...store.transactions,
          {
            id: 'tmp',
            type: 'expense',
            amount,
            title: desc,
            category: cat,
            date: todayIso(),
            note: '',
            recurring: false,
            createdAt: '',
          },
        ],
        monthKey,
        currency,
        store.settings.savingsTargetPercent ?? 20,
      );
      return {
        text: `Logged expense: -${formatMoney(amount, currency)} for "${desc}" under ${cat}.\nMonth spent: ${formatMoney(
          updatedReport.totalExpenses,
          currency,
        )} · Net: ${formatMoney(updatedReport.netBalance, currency)}.`,
        modelLabel: 'Instant Local',
        links: [{ label: 'Open Money', action: 'navigate', target: 'finance' }],
        suggestedModule: 'finance',
      };
    }
  }

  // 4. Instant local Income logging
  const incomeMatch = input.match(
    /^(?:income|earned|received|got|made|\+)\s*[₪$€]?\s*(\d+(?:[.,]\d+)?)\s*(?:[₪$€]|nis|ils|usd)?\s*(?:from|for)?\s*(.*)$/i,
  );
  if (incomeMatch && !looksLikeQuestion) {
    const amount = parseFloat(incomeMatch[1].replace(',', '.'));
    const desc = incomeMatch[2].trim() || 'Income';
    if (Number.isFinite(amount) && amount > 0) {
      const cat = inferIncomeCategory(desc);
      store.addTransaction({
        type: 'income',
        amount,
        title: desc.charAt(0).toUpperCase() + desc.slice(1),
        category: cat,
        date: todayIso(),
      });
      return {
        text: `Logged income: +${formatMoney(amount, currency)} for "${desc}" (${cat}).`,
        modelLabel: 'Instant Local',
        links: [{ label: 'Open Money', action: 'navigate', target: 'finance' }],
        suggestedModule: 'finance',
      };
    }
  }

  // 5. Instant local Shopping items (skip questions so conversational sentences go to AI)
  const shopMatch = !looksLikeQuestion
    ? input.match(/^(?:buy|shopping|grocery|groceries)\s+(.+)$/i) ||
      input.match(/^add\s+(.+?)\s+to\s+(?:my\s+)?(?:shopping|groceries|list)$/i)
    : null;
  if (shopMatch && !/^(me |something |anything |if |or |whether )/i.test(shopMatch[1].trim())) {
    const rawItems = shopMatch[1]
      .split(/,| and /i)
      .map((s) => s.trim())
      .filter(Boolean);
    const defaultListId = store.shoppingLists[0]?.id ?? 'list_groceries';
    const addedNames: string[] = [];

    for (const part of rawItems) {
      const qtyMatch = part.match(/^(.*?)\s*[x×*]\s*(\d+(?:\.\d+)?)$/i);
      const name = qtyMatch ? qtyMatch[1].trim() : part;
      const qty = qtyMatch ? qtyMatch[2] : '1';
      if (!name) continue;
      const cat = inferShoppingCategory(name);
      const baseList = store.shoppingLists.find((l) =>
        l.name.toLowerCase().includes('base'),
      );
      const targetListId =
        cat === 'Base & Gear' && baseList ? baseList.id : defaultListId;

      store.addShoppingItem({
        listId: targetListId,
        name: name.charAt(0).toUpperCase() + name.slice(1),
        quantity: qty,
        unit: 'pcs',
        category: cat,
      });
      addedNames.push(qty !== '1' ? `${name} ×${qty}` : name);
    }

    if (addedNames.length > 0) {
      return {
        text: `Added to Shopping: ${addedNames.join(', ')}.`,
        modelLabel: 'Instant Local',
        links: [{ label: 'Open Shopping', action: 'navigate', target: 'shopping' }],
        suggestedModule: 'shopping',
      };
    }
  }

  // 6. Instant local To-Do task (never hijack conversational questions like "remind me how much...")
  const todoMatch = !looksLikeQuestion
    ? input.match(/^(?:todo|to-do|task|remind me to)\s+(.+)$/i)
    : null;
  if (todoMatch) {
    let body = todoMatch[1].trim();
    let dueDate = '';
    let priority: 'low' | 'normal' | 'high' = 'normal';

    if (/\btoday\b/i.test(body)) {
      dueDate = todayIso();
      body = body.replace(/\btoday\b/gi, '').trim();
    } else if (/\btomorrow\b/i.test(body)) {
      dueDate = tomorrowIso();
      body = body.replace(/\btomorrow\b/gi, '').trim();
    }
    if (/\b(high|urgent|important)\b/i.test(body)) {
      priority = 'high';
      body = body.replace(/\b(high|urgent|important)\b/gi, '').trim();
    }

    const cleanTitle = body.replace(/\s+/g, ' ').trim();
    if (cleanTitle) {
      const cat = inferTodoCategory(cleanTitle);
      store.addTodo({
        title: cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1),
        category: cat,
        priority,
        dueDate,
      });
      return {
        text: `Added task: "${cleanTitle}" (${cat}${
          priority === 'high' ? ', High priority' : ''
        }${dueDate ? `, due ${dueDate}` : ''}).`,
        modelLabel: 'Instant Local',
        links: [{ label: 'Open To-Do', action: 'navigate', target: 'todos' }],
        suggestedModule: 'todos',
      };
    }
  }

  // 7. Instant local CRM log / lookup (only short-circuit if an Army Contact actually matches!)
  const logMatch = input.match(/^log\s+(\S+)\s+(.+)$/i);
  if (logMatch) {
    const matches = findMatchingContacts(store.contacts, logMatch[1]);
    if (matches.length > 0) {
      const target = matches[0];
      store.addContactInteraction(target.id, {
        type: 'note',
        summary: logMatch[2].trim(),
      });
      return {
        text: `Logged note on ${target.rank ? `${target.rank} ` : ''}${target.fullName}: "${logMatch[2].trim()}".`,
        modelLabel: 'Instant Local',
        links: [{ label: 'Open Contacts', action: 'navigate', target: 'crm' }],
        suggestedModule: 'crm',
      };
    }
  }

  const contactMatch = !looksLikeQuestion
    ? input.match(/^(?:find|call|contact|phone|whatsapp)\s+(.+)$/i)
    : null;
  if (contactMatch) {
    const matches = findMatchingContacts(store.contacts, contactMatch[1]);
    if (matches.length > 0) {
      const c = matches[0];
      const links: AssistantActionLink[] = [];
      if (c.phone) {
        links.push({ label: `Call ${c.fullName.split(' ')[0]}`, action: 'call', target: c.phone });
        links.push({ label: 'WhatsApp', action: 'whatsapp', target: c.phone });
      }
      links.push({ label: 'Open Contacts', action: 'navigate', target: 'crm' });
      return {
        text: `${c.rank ? `${c.rank} ` : ''}${c.fullName}${c.role ? ` — ${c.role}` : ''}\n${
          c.unit ? `${c.unit}` : ''
        }${c.baseLocation ? ` · ${c.baseLocation}` : ''}\nPhone: ${
          c.phone || 'Not saved'
        }${c.callsign ? ` · Callsign: ${c.callsign}` : ''}`,
        modelLabel: 'Instant Local',
        links,
      };
    } else if (!hasAnyKey) {
      return {
        text: `No army contact matched "${contactMatch[1]}".`,
        links: [{ label: 'Open Contacts', action: 'navigate', target: 'crm' }],
      };
    }
  }

  // 8. If an active Agent OR any AI key is configured, route through the multi-provider agent engine!
  if (hasAnyKey) {
    const selectedAgent: AgentProfile = activeAgent ?? buildDefaultAgent();
    const run = await runAgentMission(selectedAgent, input, store, history, {
      onStream,
      voiceMode,
    });
    if (run.ok) {
      return {
        text: run.text,
        reasoning: run.reasoning,
        agentName: selectedAgent.name,
        modelLabel: run.usedModel,
        links: run.links,
      };
    }
    return {
      text: `Model error (${run.usedModel}):\n${run.text}\n\nCheck your API keys in Settings or switch this agent's model in the Crew tab.`,
      agentName: selectedAgent.name,
      links: [{ label: 'Open Settings', action: 'navigate', target: 'settings' }],
    };
  }

  // 9. Offline spending summary & tips fallback when zero API keys are configured
  if (
    /(save|saving|tips|spend less|spending|spent|money|budget|balance|income|summary|breakdown|expense)/.test(
      lower,
    )
  ) {
    const report = computeMonthlyReport(
      store.transactions,
      monthKey,
      currency,
      store.settings.savingsTargetPercent ?? 20,
    );

    if (/(tip|save|spend less|cut|advice|reduce)/.test(lower)) {
      const tipLines = report.tips
        .slice(0, 3)
        .map((t) => `• ${t.title} — ${t.detail}`);
      return {
        text: `Saving tips for ${monthKey}:\n${tipLines.join('\n')}`,
        modelLabel: 'Offline Engine',
        links: [{ label: 'Open Money', action: 'navigate', target: 'finance' }],
      };
    }

    const topCats = report.breakdown
      .slice(0, 3)
      .map((b) => `${b.category}: ${formatMoney(b.amount, currency)} (${b.sharePercent}%)`)
      .join('\n• ');

    return {
      text: `Money summary (${monthKey}):\nIn: ${formatMoney(
        report.totalIncome,
        currency,
      )} · Out: ${formatMoney(report.totalExpenses, currency)} · Net: ${formatMoney(
        report.netBalance,
        currency,
      )}${
        report.savingsRatePercent !== null
          ? ` (${report.savingsRatePercent}% saved)`
          : ''
      }${topCats ? `\n\nTop spending:\n• ${topCats}` : ''}`,
      modelLabel: 'Offline Engine',
      links: [{ label: 'Open Money', action: 'navigate', target: 'finance' }],
    };
  }

  return {
    text:
      'I didn’t recognize that as a quick command. Try "spent 45 on coffee", "buy milk x2", "todo pack gear tomorrow", or add a free Gemini / OpenRouter key in Settings to unlock all models & your Agent Crew.',
  };
}
