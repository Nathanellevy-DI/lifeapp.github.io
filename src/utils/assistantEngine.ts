import {
  computeMonthlyReport,
  formatMoney,
  getMonthKey,
} from '../modules/finance/spendingInsights';
import type { AppStore } from '../store/useAppStore';
import type {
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
  createdAt: string;
  links?: AssistantActionLink[];
}

const GEMINI_MODEL_CANDIDATES = [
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

function extractGeminiText(data: GeminiResponse): string {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  // Filter out internal reasoning/thought blocks from Gemini 3+ models
  const visible = parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text!.trim())
    .filter(Boolean);
  if (visible.length > 0) return visible.join('\n').trim();
  // Fallback if all parts lacked explicit thought flags
  return parts
    .map((p) => (typeof p.text === 'string' ? p.text.trim() : ''))
    .filter(Boolean)
    .join('\n')
    .trim();
}

export async function testGeminiConnection(
  apiKey: string,
): Promise<{ ok: boolean; model?: string; message: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, message: 'Enter a Gemini API key first.' };
  }

  let lastError = 'Connection failed.';
  for (const model of GEMINI_MODEL_CANDIDATES) {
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
      // Stop early on invalid API key (400/401/403 API_KEY_INVALID)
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
): { cleanText: string; links: AssistantActionLink[] } {
  const links: AssistantActionLink[] = [];
  const seenModules = new Set<string>();

  const cleanText = rawText
    .replace(/<<<ACTION\s*(\{[\s\S]*?\})\s*>>>/g, (_match, jsonStr: string) => {
      try {
        const action = JSON.parse(jsonStr) as StructuredAction;
        if (
          action.type === 'add_expense' &&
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
          if (!seenModules.has('finance')) {
            seenModules.add('finance');
            links.push({ label: 'Open Money', action: 'navigate', target: 'finance' });
          }
        } else if (
          action.type === 'add_income' &&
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
          if (!seenModules.has('finance')) {
            seenModules.add('finance');
            links.push({ label: 'Open Money', action: 'navigate', target: 'finance' });
          }
        } else if (action.type === 'add_shopping' && (action.name || action.title)) {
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
          if (!seenModules.has('shopping')) {
            seenModules.add('shopping');
            links.push({ label: 'Open Shopping', action: 'navigate', target: 'shopping' });
          }
        } else if (action.type === 'add_todo' && action.title) {
          const title = action.title.trim();
          store.addTodo({
            title,
            category: (action.category as TodoCategory) || inferTodoCategory(title),
            priority: action.priority || 'normal',
            dueDate: action.dueDate || '',
          });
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

  return { cleanText, links };
}

async function askOptionalGemini(
  apiKey: string,
  userPrompt: string,
  store: AppStore,
  history: AssistantMessage[],
): Promise<{ ok: boolean; text: string; links?: AssistantActionLink[] }> {
  const currency = store.settings.currency ?? 'ILS';
  const monthKey = getMonthKey(todayIso());
  const report = computeMonthlyReport(
    store.transactions,
    monthKey,
    currency,
    store.settings.savingsTargetPercent ?? 20,
  );

  const systemContext = [
    `You are LifeApp Assistant inside a personal iPhone Duo app (Shopping, To-Do, Money/Expenses, Army CRM).`,
    `Be concise, practical, and friendly (2–5 short lines unless asked for detail).`,
    `Live user context (today is ${todayIso()}, currency ${currency}):`,
    `- Month ${monthKey}: Income ${formatMoney(report.totalIncome, currency)}, Expenses ${formatMoney(
      report.totalExpenses,
      currency,
    )}, Net ${formatMoney(report.netBalance, currency)}${
      report.savingsRatePercent !== null ? ` (${report.savingsRatePercent}% saved)` : ''
    }`,
    `- Top spending: ${
      report.breakdown
        .slice(0, 5)
        .map((b) => `${b.category} ${formatMoney(b.amount, currency)} (${b.sharePercent}%)`)
        .join(', ') || 'None yet'
    }`,
    `- Active tasks (${store.todos.filter((t) => !t.completed).length}): ${
      store.todos
        .filter((t) => !t.completed)
        .slice(0, 5)
        .map((t) => t.title)
        .join('; ') || 'None'
    }`,
    `- Pending shopping items (${store.shoppingItems.filter((i) => !i.checked).length}): ${
      store.shoppingItems
        .filter((i) => !i.checked)
        .slice(0, 6)
        .map((i) => i.name)
        .join(', ') || 'None'
    }`,
    `If the user asks to log an expense, income, shopping item, or to-do task, append one or more exact action tags at the very end of your reply:`,
    `<<<ACTION {"type":"add_expense","amount":50,"title":"Coffee","category":"Food & Dining"}>>>`,
    `<<<ACTION {"type":"add_income","amount":1000,"title":"Bonus","category":"Salary"}>>>`,
    `<<<ACTION {"type":"add_shopping","name":"Milk","quantity":"2"}>>>`,
    `<<<ACTION {"type":"add_todo","title":"Call dentist","priority":"high","dueDate":"${tomorrowIso()}"}>>>`,
  ].join('\n');

  const recentTurns = history
    .filter((m) => m.id !== 'welcome')
    .slice(-8)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: m.text }],
    }));

  let lastError = 'Could not reach Gemini API.';

  for (const model of GEMINI_MODEL_CANDIDATES) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey,
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemContext }] },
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
          const { cleanText, links } = applyStructuredActions(rawText, store);
          return {
            ok: true,
            text: cleanText || 'Done!',
            links: links.length > 0 ? links : undefined,
          };
        }
      }

      lastError = data.error?.message
        ? `Gemini (${model}) returned HTTP ${res.status}: ${data.error.message}`
        : `Gemini (${model}) returned HTTP ${res.status}.`;

      // Don't burn retries if the API key itself is invalid or blocked
      if (
        res.status === 400 &&
        /api key|invalid/i.test(data.error?.message ?? '')
      ) {
        break;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Network request failed.';
    }
  }

  return { ok: false, text: lastError };
}

export async function runAssistantCommand(
  rawInput: string,
  store: AppStore,
  history: AssistantMessage[] = [],
): Promise<{
  text: string;
  links?: AssistantActionLink[];
  suggestedModule?: AppModuleId;
}> {
  const input = rawInput.trim();
  const lower = input.toLowerCase();
  const currency = store.settings.currency ?? 'ILS';
  const monthKey = getMonthKey(todayIso());
  const hasGeminiKey = Boolean(store.settings.geminiApiKey?.trim());

  // 1. Help / capabilities
  if (/^(help|\?|what can you do|commands)$/.test(lower)) {
    return {
      text: [
        'I can update your app data live on the fly:',
        '• Expenses: "spent 48 on coffee" or "paid 240 gas"',
        '• Income: "income 9500 salary" or "got 1200 reserve"',
        '• Spending & tips: "how much did I spend?" or "tips to save money"',
        '• Shopping: "buy milk x2, eggs, bread"',
        '• To-Do: "todo call dentist tomorrow high"',
        '• Army CRM: "find Omer" or "log Daniel confirmed pickup"',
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
        'I can update your live expenses, shopping, tasks, and contacts right here — but rewriting the app’s source code still happens in Antigravity (since GitHub Pages serves a static app). You can copy this request for Antigravity or log it as a GitHub Issue in one tap:',
      links: [
        { label: 'Copy for Antigravity', action: 'copy-feature', target: input },
        { label: 'Open GitHub Issue', action: 'github-issue', target: issueUrl },
      ],
    };
  }

  // 3. Log Expense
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
        links: [{ label: 'Open Money', action: 'navigate', target: 'finance' }],
        suggestedModule: 'finance',
      };
    }
  }

  // 4. Log Income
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
        links: [{ label: 'Open Money', action: 'navigate', target: 'finance' }],
        suggestedModule: 'finance',
      };
    }
  }

  // 5. Add Shopping items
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
        links: [{ label: 'Open Shopping', action: 'navigate', target: 'shopping' }],
        suggestedModule: 'shopping',
      };
    }
  }

  // 6. Add To-Do task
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
        links: [{ label: 'Open To-Do', action: 'navigate', target: 'todos' }],
        suggestedModule: 'todos',
      };
    }
  }

  // 7. Log interaction to an Army Contact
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
        links: [{ label: 'Open Contacts', action: 'navigate', target: 'crm' }],
        suggestedModule: 'crm',
      };
    }
  }

  // 8. Find / Call Army Contact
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
      links,
    };
  }

  // 9. Offline quick spending summary & tips (when no Gemini key or short preset query)
  if (
    !hasGeminiKey &&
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
      links: [{ label: 'Open Money', action: 'navigate', target: 'finance' }],
    };
  }

  // 10. Gemini API conversation & smart action execution when API key is configured
  if (hasGeminiKey) {
    const ai = await askOptionalGemini(
      store.settings.geminiApiKey.trim(),
      input,
      store,
      history,
    );
    if (ai.ok) {
      return { text: ai.text, links: ai.links };
    }
    return {
      text: `Gemini API error:\n${ai.text}\n\nCheck your key in Settings (or tap "Test Key"). Offline shortcuts like "spent 45 on coffee" still work anytime.`,
      links: [{ label: 'Open Settings', action: 'navigate', target: 'settings' }],
    };
  }

  // Fallback when no Gemini key is set
  return {
    text:
      'I didn’t recognize that as a quick action. Try:\n• "spent 45 on coffee"\n• "income 9000 salary"\n• "buy milk x2, bread"\n• "todo pack gear tomorrow high"\n• "tips to save money"\n• "find Omer"\n\nOr add a Gemini API key in Settings for full chat.',
  };
}
