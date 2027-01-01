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
  agentName?: string;
  modelLabel?: string;
  createdAt: string;
  links?: AssistantActionLink[];
}

export interface AgentRunResult {
  ok: boolean;
  text: string;
  usedModel: string;
  elapsedMs: number;
  links?: AssistantActionLink[];
  actionsApplied: number;
}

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
    };
  }>;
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

function buildSystemInstruction(store: AppStore, agent?: AgentProfile | null): string {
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
      'Be concise, practical, and direct (2–6 crisp lines unless asked for detail).',
  ];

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
      `When the user asks to add/log items into the app, append one or more exact action tags at the end of your reply:\n${toolHints.join(
        '\n',
      )}`,
    );
  }

  return contextLines.join('\n');
}

async function callGeminiModel(
  apiKey: string,
  preferredModel: string,
  systemInstruction: string,
  userPrompt: string,
  history: AssistantMessage[],
): Promise<{ ok: boolean; rawText: string; usedModel: string }> {
  const candidates = [
    preferredModel,
    ...GEMINI_FALLBACK_CHAIN.filter((m) => m !== preferredModel),
  ];

  const recentTurns = history
    .filter((m) => m.id !== 'welcome')
    .slice(-8)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }],
    }));

  let lastError = 'Could not reach Gemini API.';

  for (const model of candidates) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey,
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents: [
              ...recentTurns,
              { role: 'user', parts: [{ text: userPrompt }] },
            ],
          }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as GeminiResponse;
      if (res.ok) {
        const rawText = extractGeminiText(data);
        if (rawText) {
          return { ok: true, rawText, usedModel: model };
        }
      }
      lastError = data.error?.message
        ? `Gemini (${model}) HTTP ${res.status}: ${data.error.message}`
        : `Gemini (${model}) HTTP ${res.status}`;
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

  return { ok: false, rawText: lastError, usedModel: preferredModel };
}

async function callOpenAICompatible(
  endpointUrl: string,
  apiKey: string,
  modelId: string,
  systemInstruction: string,
  userPrompt: string,
  history: AssistantMessage[],
  extraHeaders?: Record<string, string>,
): Promise<{ ok: boolean; rawText: string; usedModel: string }> {
  const recentTurns = history
    .filter((m) => m.id !== 'welcome')
    .slice(-8)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.text,
    }));

  try {
    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        ...(extraHeaders ?? {}),
      },
      body: JSON.stringify({
        model: modelId,
        messages: [
          { role: 'system', content: systemInstruction },
          ...recentTurns,
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    const data = (await res.json().catch(() => ({}))) as OpenAIChatResponse;
    if (res.ok) {
      const rawText = extractOpenAIText(data);
      if (rawText) {
        return { ok: true, rawText, usedModel: modelId };
      }
    }
    return {
      ok: false,
      rawText: data.error?.message
        ? `${modelId} HTTP ${res.status}: ${data.error.message}`
        : `${modelId} HTTP ${res.status}`,
      usedModel: modelId,
    };
  } catch (err) {
    return {
      ok: false,
      rawText: err instanceof Error ? err.message : 'Network error',
      usedModel: modelId,
    };
  }
}

/**
 * Executes a single specialized agent (used for both 1-on-1 agent chat and parallel Crew Dispatch).
 * Supports OmniRoute Gateway, Gemini, Groq, OpenRouter, and Custom endpoints with automatic free-tier fallback.
 */
export async function runAgentMission(
  agent: AgentProfile,
  prompt: string,
  store: AppStore,
  history: AssistantMessage[] = [],
): Promise<AgentRunResult> {
  const started = Date.now();
  const systemInstruction = buildSystemInstruction(store, agent);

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
  ): Promise<{ ok: boolean; rawText: string; usedModel: string } | null> => {
    if (provider === 'omniroute') {
      if (!omniRouteBase) return null;
      return callOpenAICompatible(
        `${omniRouteBase}/chat/completions`,
        omniRouteKey,
        modelId || 'auto/cheap',
        systemInstruction,
        prompt,
        history,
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
      );
    }
    if (provider === 'openrouter') {
      if (!openRouterKey) return null;
      return callOpenAICompatible(
        'https://openrouter.ai/api/v1/chat/completions',
        openRouterKey,
        modelId || 'openrouter/free',
        systemInstruction,
        prompt,
        history,
        {
          'HTTP-Referer':
            typeof window !== 'undefined'
              ? window.location.origin
              : 'https://lifeapp.github.io',
          'X-Title': 'LifeApp',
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
    );
  };

  // 1. Try the agent's primary provider first
  let result = await runProvider(agent.provider, agent.modelId);
  let fallbackNotice = '';
  const primaryMissing = result === null;

  // 2. OmniRoute-style free-tier stacking fallback if primary isn't configured or hits rate limit/error
  if (!result || !result.ok) {
    const primaryErr = result?.rawText;
    const fallbackOrder: Array<{
      provider: AgentProfile['provider'];
      modelId: string;
    }> = [
      { provider: 'omniroute', modelId: 'auto/cheap' },
      { provider: 'gemini', modelId: 'gemini-3.8-flash' },
      { provider: 'groq', modelId: 'openai/gpt-oss-120b' },
      { provider: 'openrouter', modelId: 'openrouter/free' },
    ];

    for (const candidate of fallbackOrder) {
      if (candidate.provider === agent.provider) continue;
      const attempt = await runProvider(candidate.provider, candidate.modelId);
      if (attempt && attempt.ok) {
        result = attempt;
        fallbackNotice = primaryMissing
          ? `\n\n(Auto-routed via ${attempt.usedModel} — configure ${agent.provider} in Settings to run ${agent.modelId})`
          : `\n\n(Fallback via ${attempt.usedModel} after ${agent.provider} error)`;
        break;
      }
    }

    if (!result) {
      return {
        ok: false,
        text: `Configure ${agent.provider} (or connect OmniRoute, Gemini, Groq, or OpenRouter) in Settings to run ${agent.modelId}.`,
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

  const { cleanText, links, actionsApplied } = applyStructuredActions(
    result.rawText,
    store,
    agent.scopes,
  );

  return {
    ok: true,
    text: `${cleanText || 'Done.'}${fallbackNotice}`,
    usedModel: result.usedModel,
    elapsedMs,
    links: links.length > 0 ? links : undefined,
    actionsApplied,
  };
}

export async function runAssistantCommand(
  rawInput: string,
  store: AppStore,
  history: AssistantMessage[] = [],
  activeAgent?: AgentProfile | null,
): Promise<{
  text: string;
  agentName?: string;
  modelLabel?: string;
  links?: AssistantActionLink[];
  suggestedModule?: AppModuleId;
}> {
  const input = rawInput.trim();
  const lower = input.toLowerCase();
  const currency = store.settings.currency ?? 'ILS';
  const monthKey = getMonthKey(todayIso());
  const hasAnyKey = Boolean(
    store.settings.omniRouteBaseUrl?.trim() ||
      store.settings.geminiApiKey?.trim() ||
      store.settings.groqApiKey?.trim() ||
      store.settings.openRouterApiKey?.trim() ||
      store.settings.customApiBaseUrl?.trim(),
  );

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
        'Or pick any specialist in the Crew bar (or Dispatch multiple agents in parallel) via OmniRoute, Gemini, Groq, OpenRouter (Gemma 4 / Nemotron / Kimi), or Custom endpoints.',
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
  if (expenseMatch) {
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
  if (incomeMatch) {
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

  // 5. Instant local Shopping items
  const shopMatch =
    input.match(/^(?:buy|shopping|grocery|groceries)\s+(.+)$/i) ||
    input.match(/^add\s+(.+?)\s+to\s+(?:my\s+)?(?:shopping|groceries|list)$/i);
  if (shopMatch) {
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

  // 6. Instant local To-Do task
  const todoMatch = input.match(
    /^(?:todo|to-do|task|remind me to|remind me)\s+(.+)$/i,
  );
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

  // 7. Instant local CRM log / lookup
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

  const contactMatch = input.match(/^(?:find|call|contact|phone|whatsapp)\s+(.+)$/i);
  if (contactMatch) {
    const matches = findMatchingContacts(store.contacts, contactMatch[1]);
    if (matches.length === 0) {
      return {
        text: `No army contact matched "${contactMatch[1]}".`,
        links: [{ label: 'Open Contacts', action: 'navigate', target: 'crm' }],
      };
    }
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
  }

  // 8. If an active Agent OR any AI key is configured, route through the multi-provider agent engine!
  if (hasAnyKey) {
    const defaultProvider: AgentProfile['provider'] = store.settings.omniRouteBaseUrl?.trim()
      ? 'omniroute'
      : store.settings.geminiApiKey?.trim()
        ? 'gemini'
        : store.settings.groqApiKey?.trim()
          ? 'groq'
          : store.settings.openRouterApiKey?.trim()
            ? 'openrouter'
            : 'custom';
    const defaultModel =
      defaultProvider === 'omniroute'
        ? 'auto/cheap'
        : defaultProvider === 'gemini'
          ? 'gemini-3.8-flash'
          : defaultProvider === 'groq'
            ? 'openai/gpt-oss-120b'
            : 'openrouter/free';

    const selectedAgent: AgentProfile = activeAgent ?? {
      id: 'default_assistant',
      name: 'LifeApp Assistant',
      role: 'General Assistant',
      provider: defaultProvider,
      modelId: defaultModel,
      systemPrompt:
        'You are a concise, practical personal assistant inside LifeApp on iPhone Duo.',
      trainingRules: [],
      scopes: ['finance', 'shopping', 'todos', 'crm'],
      enabled: true,
      createdAt: '',
    };

    const run = await runAgentMission(selectedAgent, input, store, history);
    if (run.ok) {
      return {
        text: run.text,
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
