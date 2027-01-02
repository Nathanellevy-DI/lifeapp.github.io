import { useCallback, useEffect, useState } from 'react';
import type {
  AIProviderId,
  AgentProfile,
  AppDataSnapshot,
  AppSettings,
  ArmyContact,
  ContactInteraction,
  ModelUsageStats,
  SavedChatMessage,
  ShoppingCategory,
  ShoppingItem,
  ShoppingList,
  TodoCategory,
  TodoItem,
  TodoPriority,
  Transaction,
  TransactionType,
} from '../types/models';

const STORAGE_KEY = 'lifeapp_duo_state_v1';

interface PersistedState {
  version: number;
  shoppingLists: ShoppingList[];
  shoppingItems: ShoppingItem[];
  todos: TodoItem[];
  transactions: Transaction[];
  contacts: ArmyContact[];
  agents: AgentProfile[];
  chatThreads: Record<string, SavedChatMessage[]>;
  modelUsage: Record<string, ModelUsageStats>;
  settings: AppSettings;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function offsetDate(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createInitialState(): PersistedState {
  const now = new Date().toISOString();
  const groceriesId = 'list_groceries';
  const baseGearId = 'list_base';

  return {
    version: 1,
    shoppingLists: [
      { id: groceriesId, name: 'Groceries', createdAt: now },
      { id: baseGearId, name: 'Base & Gear', createdAt: now },
    ],
    shoppingItems: [
      {
        id: 'item_1',
        listId: groceriesId,
        name: 'Whole Milk 3%',
        quantity: '2',
        unit: 'L',
        category: 'Dairy & Eggs',
        note: 'Carton, not bag',
        checked: false,
        priority: 'normal',
        createdAt: now,
      },
      {
        id: 'item_2',
        listId: groceriesId,
        name: 'Free-Range Eggs',
        quantity: '12',
        unit: 'pcs',
        category: 'Dairy & Eggs',
        note: 'Size L',
        checked: false,
        priority: 'normal',
        createdAt: now,
      },
      {
        id: 'item_3',
        listId: groceriesId,
        name: 'Cherry Tomatoes & Cucumbers',
        quantity: '1',
        unit: 'kg',
        category: 'Produce',
        note: '',
        checked: false,
        priority: 'normal',
        createdAt: now,
      },
      {
        id: 'item_4',
        listId: groceriesId,
        name: 'Sourdough Bread',
        quantity: '1',
        unit: 'loaf',
        category: 'Bakery',
        note: 'Sliced',
        checked: false,
        priority: 'urgent',
        createdAt: now,
      },
      {
        id: 'item_5',
        listId: groceriesId,
        name: 'Chicken Breast',
        quantity: '1.5',
        unit: 'kg',
        category: 'Meat & Deli',
        note: 'Fresh tray',
        checked: false,
        priority: 'normal',
        createdAt: now,
      },
      {
        id: 'item_6',
        listId: groceriesId,
        name: 'Ground Black Coffee',
        quantity: '2',
        unit: 'pack',
        category: 'Beverages',
        note: 'Fine grind',
        checked: true,
        priority: 'normal',
        createdAt: now,
        checkedAt: now,
      },
      {
        id: 'item_7',
        listId: baseGearId,
        name: 'Thermal Crew Socks',
        quantity: '4',
        unit: 'pair',
        category: 'Base & Gear',
        note: 'Merino blend',
        checked: false,
        priority: 'urgent',
        createdAt: now,
      },
      {
        id: 'item_8',
        listId: baseGearId,
        name: 'AA Lithium Batteries',
        quantity: '8',
        unit: 'pcs',
        category: 'Base & Gear',
        note: 'For headlamp & optic',
        checked: false,
        priority: 'normal',
        createdAt: now,
      },
      {
        id: 'item_9',
        listId: baseGearId,
        name: 'Zip Ties (Black Heavy Duty)',
        quantity: '1',
        unit: 'pack',
        category: 'Base & Gear',
        note: '200mm',
        checked: false,
        priority: 'normal',
        createdAt: now,
      },
    ],
    contacts: [
      {
        id: 'cnt_1',
        fullName: 'Daniel Cohen',
        rank: 'Capt',
        unit: 'Company B · 51st Bn',
        role: 'Company Commander',
        baseLocation: 'Northern Sector HQ',
        phone: '+972 52-418-2901',
        secondaryPhone: '',
        email: '',
        callsign: 'Bravo-6',
        status: 'Command',
        tags: ['HQ', 'Command', 'Approvals'],
        notes: 'Prefers brief WhatsApp messages before 21:00. Weekly sync every Sunday morning.',
        followUpDate: offsetDate(1),
        pinned: true,
        interactions: [
          {
            id: 'int_1',
            type: 'call',
            summary: 'Confirmed reserve schedule dates and equipment sign-off.',
            createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
          },
          {
            id: 'int_2',
            type: 'message',
            summary: 'Sent updated roster sheet for next month.',
            createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cnt_2',
        fullName: 'Omer Mizrahi',
        rank: 'SSgt',
        unit: 'Logistics · 51st Bn',
        role: 'Quartermaster / Supply NCO',
        baseLocation: 'Depot 4 · Logistics Wing',
        phone: '+972 54-782-1140',
        secondaryPhone: '',
        email: '',
        callsign: 'Supply-2',
        status: 'Logistics',
        tags: ['Gear', 'Supply', 'Vest'],
        notes: 'Warehouse open Sun–Thu 08:30–16:00. Call 30 mins ahead for vest & radio swaps.',
        followUpDate: offsetDate(0),
        pinned: true,
        interactions: [
          {
            id: 'int_3',
            type: 'meeting',
            summary: 'Checked ceramic plate sizes; replacement harness arriving Thursday.',
            createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cnt_3',
        fullName: 'Noa Ben-David',
        rank: '1Lt',
        unit: 'Medical · Brigade Staff',
        role: 'Battalion Medic Officer',
        baseLocation: 'Main Clinic',
        phone: '+972 50-619-4432',
        secondaryPhone: '',
        email: '',
        callsign: 'Med-1',
        status: 'Medical',
        tags: ['Medical', 'Forms'],
        notes: 'Handles medical clearance forms and refresher course sign-ups.',
        followUpDate: '',
        pinned: false,
        interactions: [
          {
            id: 'int_4',
            type: 'note',
            summary: 'Submitted annual medical form; approved through Q4.',
            createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cnt_4',
        fullName: 'Itay Peretz',
        rank: 'Sgt',
        unit: 'Platoon 2 · Company B',
        role: 'Transport & Vehicle Lead',
        baseLocation: 'Motor Pool',
        phone: '+972 53-904-7715',
        secondaryPhone: '',
        email: '',
        callsign: 'Wheels-4',
        status: 'Reserve',
        tags: ['Transport', 'Carpool'],
        notes: 'Lives in Tel Aviv; coordinates rides to base on Sunday mornings.',
        followUpDate: offsetDate(5),
        pinned: false,
        interactions: [],
        createdAt: now,
        updatedAt: now,
      },
    ],
    todos: [
      {
        id: 'todo_1',
        title: 'Confirm reserve dates with Capt. Daniel',
        note: 'Send availability window before 18:00',
        category: 'Army',
        priority: 'high',
        dueDate: offsetDate(0),
        completed: false,
        createdAt: now,
      },
      {
        id: 'todo_2',
        title: 'Check replacement vest harness at Depot 4',
        note: 'Call Omer 30 mins prior',
        category: 'Army',
        priority: 'normal',
        dueDate: offsetDate(1),
        completed: false,
        createdAt: now,
      },
      {
        id: 'todo_3',
        title: 'Pick up dry cleaning & drop off package',
        note: 'Closes at 19:00',
        category: 'Errands',
        priority: 'normal',
        dueDate: offsetDate(0),
        completed: false,
        createdAt: now,
      },
      {
        id: 'todo_4',
        title: 'Review monthly bills & receipts',
        note: '',
        category: 'Admin',
        priority: 'low',
        dueDate: offsetDate(4),
        completed: false,
        createdAt: now,
      },
      {
        id: 'todo_5',
        title: 'Pack charger & headlamp in base bag',
        note: '',
        category: 'Personal',
        priority: 'normal',
        dueDate: '',
        completed: true,
        createdAt: now,
        completedAt: now,
      },
    ],
    transactions: [
      {
        id: 'txn_1',
        type: 'income',
        amount: 9800,
        title: 'Monthly Salary',
        category: 'Salary',
        date: offsetDate(-4),
        note: 'Primary deposit',
        recurring: true,
        createdAt: now,
      },
      {
        id: 'txn_2',
        type: 'income',
        amount: 1450,
        title: 'Reserve Duty Stipend',
        category: 'Army / Reserve',
        date: offsetDate(-2),
        note: '3-day reserve block',
        recurring: false,
        createdAt: now,
      },
      {
        id: 'txn_3',
        type: 'expense',
        amount: 3200,
        title: 'Apartment Rent',
        category: 'Housing',
        date: offsetDate(-3),
        note: 'Monthly rent transfer',
        recurring: true,
        createdAt: now,
      },
      {
        id: 'txn_4',
        type: 'expense',
        amount: 640,
        title: 'Weekly Supermarket Run',
        category: 'Groceries',
        date: offsetDate(-2),
        note: 'Produce, chicken, dairy',
        recurring: false,
        createdAt: now,
      },
      {
        id: 'txn_5',
        type: 'expense',
        amount: 195,
        title: 'Wolt Dinner & Takeout',
        category: 'Food & Dining',
        date: offsetDate(-1),
        note: 'Late evening order',
        recurring: false,
        createdAt: now,
      },
      {
        id: 'txn_6',
        type: 'expense',
        amount: 68,
        title: 'Coffee & Pastry Runs',
        category: 'Food & Dining',
        date: offsetDate(0),
        note: 'Morning café stop',
        recurring: false,
        createdAt: now,
      },
      {
        id: 'txn_7',
        type: 'expense',
        amount: 280,
        title: 'Fuel Fill-Up',
        category: 'Transport',
        date: offsetDate(-1),
        note: 'Drive to base & back',
        recurring: false,
        createdAt: now,
      },
      {
        id: 'txn_8',
        type: 'expense',
        amount: 169,
        title: 'Gym & Streaming Bundle',
        category: 'Subscriptions',
        date: offsetDate(-3),
        note: 'Auto-renew monthly',
        recurring: true,
        createdAt: now,
      },
      {
        id: 'txn_9',
        type: 'expense',
        amount: 240,
        title: 'Thermal Socks & Headlamp Batteries',
        category: 'Army & Gear',
        date: offsetDate(0),
        note: 'Base kit restock',
        recurring: false,
        createdAt: now,
      },
    ],
    agents: [
      {
        id: 'agent_finance',
        name: 'Finance Coach',
        role: 'Budget & Savings Analyst',
        provider: 'gemini',
        modelId: 'gemini-3.8-flash',
        systemPrompt:
          'You are a sharp personal finance coach. Analyze income vs. expenses, spot recurring leaks, give concrete weekly caps in the user’s currency, and log transactions when requested.',
        trainingRules: [
          'Always quote exact numbers from the current month before suggesting cuts.',
          'Prioritize keeping Food & Dining under 20% of monthly spending.',
        ],
        scopes: ['finance'],
        enabled: true,
        createdAt: now,
      },
      {
        id: 'agent_ops',
        name: 'Ops Planner',
        role: 'Tasks, Base Prep & Schedule',
        provider: 'openrouter',
        modelId: 'nvidia/nemotron-3.5-lightning:free',
        systemPrompt:
          'You are a crisp tactical day-to-day planner. Turn messy goals into prioritized To-Do items with realistic due dates and check upcoming Army CRM follow-ups.',
        trainingRules: [
          'Break complex goals into 2–4 concrete, short action items.',
          'Flag anything due today or tied to reserve duty as High priority.',
        ],
        scopes: ['todos', 'crm'],
        enabled: true,
        createdAt: now,
      },
      {
        id: 'agent_shop',
        name: 'Meal & Shop',
        role: 'Groceries & Cost-Smart Meals',
        provider: 'openrouter',
        modelId: 'google/gemma-4-31b-it:free',
        systemPrompt:
          'You plan affordable, high-protein meals and gear restocks, and directly add needed items with quantities to the Shopping List.',
        trainingRules: [
          'Favor budget-friendly supermarket staples over takeout.',
          'Always include realistic quantities when adding shopping items.',
        ],
        scopes: ['shopping', 'finance'],
        enabled: true,
        createdAt: now,
      },
      {
        id: 'agent_kimi',
        name: 'Kimi Strategist',
        role: 'Deep Research & Problem Solver',
        provider: 'openrouter',
        modelId: 'moonshotai/kimi-k2.5',
        systemPrompt:
          'You are a calm, thorough strategist for big decisions, comparisons, planning, and structured checklists across all areas of life.',
        trainingRules: [
          'Give direct, structured recommendations with pros, cons, and next steps.',
        ],
        scopes: ['finance', 'shopping', 'todos', 'crm'],
        enabled: true,
        createdAt: now,
      },
      {
        id: 'agent_omni',
        name: 'Omni Router',
        role: 'Auto-Free Multi-Provider Agent',
        provider: 'omniroute',
        modelId: 'auto/cheap',
        systemPrompt:
          'You are a versatile daily co-pilot routed through OmniRoute (or the fastest available free model). Answer concisely and take direct actions in the app when asked.',
        trainingRules: [
          'Keep replies tight and actionable (3–5 short lines).',
        ],
        scopes: ['finance', 'shopping', 'todos', 'crm'],
        enabled: true,
        createdAt: now,
      },
      {
        id: 'agent_vision',
        name: 'Vision Scanner',
        role: 'Receipts, Photos & Signs (Nemotron VL)',
        provider: 'nvidia',
        modelId: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
        systemPrompt:
          'You are a sharp multimodal vision analyst powered by NVIDIA Nemotron 3.5 Super VL. Read receipts, product labels, handwritten lists, and signs accurately, and log expenses or shopping items when asked.',
        trainingRules: [
          'When shown a receipt, extract store name, total amount, and category, then log the expense.',
          'Describe exact text, colors, and numbers clearly without guessing.',
        ],
        scopes: ['finance', 'shopping', 'todos'],
        enabled: true,
        createdAt: now,
      },
    ],
    chatThreads: {},
    modelUsage: {},
    settings: {
      theme: 'system',
      defaultModule: 'shopping',
      openOnAssistant: true,
      voiceLang: 'en-US',
      voiceAutoSpeak: false,
      preferredVoiceName: '',
      navPosition: 'auto',
      compactDensity: false,
      showCheckedItems: true,
      currency: 'ILS',
      savingsTargetPercent: 20,
      nvidiaApiKey: '',
      nvidiaBaseUrl: 'https://integrate.api.nvidia.com/v1',
      nvidiaEnableThinking: true,
      omniRouteBaseUrl: '',
      omniRouteApiKey: '',
      omniRouteSyncedModels: [],
      geminiApiKey: '',
      groqApiKey: '',
      openRouterApiKey: '',
      customApiBaseUrl: '',
      customApiKey: '',
    },
  };
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const fallback = createInitialState();
    return {
      version: 1,
      shoppingLists:
        Array.isArray(parsed.shoppingLists) && parsed.shoppingLists.length > 0
          ? parsed.shoppingLists
          : fallback.shoppingLists,
      shoppingItems: Array.isArray(parsed.shoppingItems)
        ? parsed.shoppingItems
        : fallback.shoppingItems,
      todos: Array.isArray(parsed.todos) ? parsed.todos : fallback.todos,
      transactions: Array.isArray(parsed.transactions)
        ? parsed.transactions
        : fallback.transactions,
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : fallback.contacts,
      agents:
        Array.isArray(parsed.agents) && parsed.agents.length > 0
          ? parsed.agents
          : fallback.agents,
      chatThreads:
        parsed.chatThreads && typeof parsed.chatThreads === 'object'
          ? parsed.chatThreads
          : {},
      modelUsage:
        parsed.modelUsage && typeof parsed.modelUsage === 'object'
          ? parsed.modelUsage
          : {},
      settings: { ...fallback.settings, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createInitialState();
  }
}

export function normalizePhoneForWhatsApp(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+')) {
    return digits.slice(1);
  }
  // Israeli local 05x -> 9725x convenience
  if (digits.startsWith('05') && digits.length === 10) {
    return `972${digits.slice(1)}`;
  }
  return digits;
}

export function buildContactVCard(contact: ArmyContact): string {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${contact.rank ? `${contact.rank} ` : ''}${contact.fullName}`,
    `N:;${contact.fullName};;${contact.rank};`,
    contact.unit ? `ORG:${contact.unit}` : '',
    contact.role ? `TITLE:${contact.role}` : '',
    contact.phone ? `TEL;TYPE=CELL:${contact.phone}` : '',
    contact.secondaryPhone ? `TEL;TYPE=WORK:${contact.secondaryPhone}` : '',
    contact.email ? `EMAIL:${contact.email}` : '',
    contact.notes || contact.baseLocation
      ? `NOTE:${[
          contact.baseLocation ? `Base: ${contact.baseLocation}` : '',
          contact.callsign ? `Callsign: ${contact.callsign}` : '',
          contact.notes,
        ]
          .filter(Boolean)
          .join(' | ')
          .replace(/\n/g, '\\n')}`
      : '',
    'END:VCARD',
  ].filter(Boolean);
  return lines.join('\r\n');
}

function stripChatImages(
  threads: Record<string, SavedChatMessage[]>,
): Record<string, SavedChatMessage[]> {
  const out: Record<string, SavedChatMessage[]> = {};
  for (const [k, msgs] of Object.entries(threads)) {
    out[k] = msgs.map((m) =>
      m.imageUrl?.startsWith('data:') ? { ...m, imageUrl: undefined } : m,
    );
  }
  return out;
}

export function useAppStore() {
  const [state, setState] = useState<PersistedState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      try {
        const compacted: PersistedState = {
          ...state,
          chatThreads: stripChatImages(state.chatThreads),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compacted));
      } catch {
        // Ignore storage quota errors in private browsing
      }
    }
  }, [state]);

  // --- Shopping List Actions ---
  const addShoppingList = useCallback((name: string): string => {
    const trimmed = name.trim();
    const id = makeId('list');
    if (!trimmed) return id;
    setState((prev) => ({
      ...prev,
      shoppingLists: [
        ...prev.shoppingLists,
        { id, name: trimmed, createdAt: new Date().toISOString() },
      ],
    }));
    return id;
  }, []);

  const deleteShoppingList = useCallback((listId: string) => {
    setState((prev) => {
      if (prev.shoppingLists.length <= 1) return prev;
      return {
        ...prev,
        shoppingLists: prev.shoppingLists.filter((l) => l.id !== listId),
        shoppingItems: prev.shoppingItems.filter((item) => item.listId !== listId),
      };
    });
  }, []);

  const addShoppingItem = useCallback(
    (payload: {
      listId: string;
      name: string;
      quantity?: string;
      unit?: string;
      category?: ShoppingCategory;
      note?: string;
      priority?: 'normal' | 'urgent';
    }) => {
      const trimmed = payload.name.trim();
      if (!trimmed) return;
      const newItem: ShoppingItem = {
        id: makeId('item'),
        listId: payload.listId,
        name: trimmed,
        quantity: (payload.quantity ?? '1').trim() || '1',
        unit: (payload.unit ?? 'pcs').trim(),
        category: payload.category ?? 'Other',
        note: (payload.note ?? '').trim(),
        checked: false,
        priority: payload.priority ?? 'normal',
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        shoppingItems: [newItem, ...prev.shoppingItems],
      }));
    },
    [],
  );

  const updateShoppingItem = useCallback(
    (id: string, patch: Partial<Omit<ShoppingItem, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        shoppingItems: prev.shoppingItems.map((item) =>
          item.id === id ? { ...item, ...patch } : item,
        ),
      }));
    },
    [],
  );

  const toggleShoppingItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.map((item) =>
        item.id === id
          ? {
              ...item,
              checked: !item.checked,
              checkedAt: !item.checked ? new Date().toISOString() : undefined,
            }
          : item,
      ),
    }));
  }, []);

  const deleteShoppingItem = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.filter((item) => item.id !== id),
    }));
  }, []);

  const clearCheckedItems = useCallback((listId: string) => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.filter(
        (item) => !(item.listId === listId && item.checked),
      ),
    }));
  }, []);

  const uncheckAllItems = useCallback((listId: string) => {
    setState((prev) => ({
      ...prev,
      shoppingItems: prev.shoppingItems.map((item) =>
        item.listId === listId ? { ...item, checked: false, checkedAt: undefined } : item,
      ),
    }));
  }, []);

  // --- Army CRM Actions ---
  const addContact = useCallback(
    (
      payload: Omit<ArmyContact, 'id' | 'interactions' | 'createdAt' | 'updatedAt'>,
    ): string => {
      const id = makeId('cnt');
      const now = new Date().toISOString();
      const contact: ArmyContact = {
        ...payload,
        id,
        interactions: [],
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        contacts: [contact, ...prev.contacts],
      }));
      return id;
    },
    [],
  );

  const updateContact = useCallback(
    (id: string, patch: Partial<Omit<ArmyContact, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c,
        ),
      }));
    },
    [],
  );

  const deleteContact = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((c) => c.id !== id),
    }));
  }, []);

  const togglePinContact = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) =>
        c.id === id ? { ...c, pinned: !c.pinned, updatedAt: new Date().toISOString() } : c,
      ),
    }));
  }, []);

  const addContactInteraction = useCallback(
    (contactId: string, interaction: Omit<ContactInteraction, 'id' | 'createdAt'>) => {
      const trimmed = interaction.summary.trim();
      if (!trimmed) return;
      const entry: ContactInteraction = {
        id: makeId('int'),
        type: interaction.type,
        summary: trimmed,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) =>
          c.id === contactId
            ? {
                ...c,
                interactions: [entry, ...c.interactions],
                updatedAt: new Date().toISOString(),
              }
            : c,
        ),
      }));
    },
    [],
  );

  const deleteContactInteraction = useCallback(
    (contactId: string, interactionId: string) => {
      setState((prev) => ({
        ...prev,
        contacts: prev.contacts.map((c) =>
          c.id === contactId
            ? {
                ...c,
                interactions: c.interactions.filter((i) => i.id !== interactionId),
                updatedAt: new Date().toISOString(),
              }
            : c,
        ),
      }));
    },
    [],
  );

  // --- To-Do List Actions ---
  const addTodo = useCallback(
    (payload: {
      title: string;
      note?: string;
      category?: TodoCategory;
      priority?: TodoPriority;
      dueDate?: string;
    }) => {
      const trimmed = payload.title.trim();
      if (!trimmed) return;
      const item: TodoItem = {
        id: makeId('todo'),
        title: trimmed,
        note: (payload.note ?? '').trim(),
        category: payload.category ?? 'Personal',
        priority: payload.priority ?? 'normal',
        dueDate: (payload.dueDate ?? '').trim(),
        completed: false,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        todos: [item, ...prev.todos],
      }));
    },
    [],
  );

  const updateTodo = useCallback(
    (id: string, patch: Partial<Omit<TodoItem, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        todos: prev.todos.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
    },
    [],
  );

  const toggleTodo = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      todos: prev.todos.map((t) =>
        t.id === id
          ? {
              ...t,
              completed: !t.completed,
              completedAt: !t.completed ? new Date().toISOString() : undefined,
            }
          : t,
      ),
    }));
  }, []);

  const deleteTodo = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => t.id !== id),
    }));
  }, []);

  const clearCompletedTodos = useCallback(() => {
    setState((prev) => ({
      ...prev,
      todos: prev.todos.filter((t) => !t.completed),
    }));
  }, []);

  // --- Finance / Expense Actions ---
  const addTransaction = useCallback(
    (payload: {
      type: TransactionType;
      amount: number;
      title: string;
      category: string;
      date?: string;
      note?: string;
      recurring?: boolean;
    }): string => {
      const id = makeId('txn');
      const cleanAmount = Math.round(Math.abs(payload.amount) * 100) / 100;
      const trimmedTitle = payload.title.trim();
      if (!trimmedTitle || !Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        return id;
      }
      const entry: Transaction = {
        id,
        type: payload.type,
        amount: cleanAmount,
        title: trimmedTitle,
        category: payload.category || (payload.type === 'income' ? 'Salary' : 'Other'),
        date: payload.date?.trim() || offsetDate(0),
        note: (payload.note ?? '').trim(),
        recurring: Boolean(payload.recurring),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        transactions: [entry, ...prev.transactions],
      }));
      return id;
    },
    [],
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<Transaction, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === id
            ? {
                ...t,
                ...patch,
                amount:
                  patch.amount !== undefined
                    ? Math.round(Math.abs(patch.amount) * 100) / 100
                    : t.amount,
              }
            : t,
        ),
      }));
    },
    [],
  );

  const deleteTransaction = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  }, []);

  // --- Agent Crew Actions ---
  const addAgent = useCallback(
    (payload: Omit<AgentProfile, 'id' | 'createdAt'>): string => {
      const id = makeId('agent');
      const entry: AgentProfile = {
        ...payload,
        id,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        agents: [...prev.agents, entry],
      }));
      return id;
    },
    [],
  );

  const updateAgent = useCallback(
    (id: string, patch: Partial<Omit<AgentProfile, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        agents: prev.agents.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }));
    },
    [],
  );

  const deleteAgent = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      agents: prev.agents.filter((a) => a.id !== id),
    }));
  }, []);

  const addAgentTrainingRule = useCallback((agentId: string, rule: string) => {
    const trimmed = rule.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      agents: prev.agents.map((a) =>
        a.id === agentId
          ? { ...a, trainingRules: [...a.trainingRules, trimmed] }
          : a,
      ),
    }));
  }, []);

  const removeAgentTrainingRule = useCallback((agentId: string, index: number) => {
    setState((prev) => ({
      ...prev,
      agents: prev.agents.map((a) =>
        a.id === agentId
          ? {
              ...a,
              trainingRules: a.trainingRules.filter((_, idx) => idx !== index),
            }
          : a,
      ),
    }));
  }, []);

  // --- Chat History Actions ---
  const appendChatMessage = useCallback(
    (threadId: string, msg: SavedChatMessage) => {
      setState((prev) => {
        const existing = prev.chatThreads[threadId] ?? [];
        const combined = [...existing, msg].slice(-80);
        // Keep base64 data URIs only on the 2 most recent messages per thread to protect iOS storage quota
        const compacted = combined.map((m, idx) =>
          idx < combined.length - 2 && m.imageUrl?.startsWith('data:')
            ? { ...m, imageUrl: undefined }
            : m,
        );
        return {
          ...prev,
          chatThreads: {
            ...prev.chatThreads,
            [threadId]: compacted,
          },
        };
      });
    },
    [],
  );

  const clearChatThread = useCallback((threadId: string) => {
    setState((prev) => {
      const next = { ...prev.chatThreads };
      delete next[threadId];
      return { ...prev, chatThreads: next };
    });
  }, []);

  const clearAllChatThreads = useCallback(() => {
    setState((prev) => ({ ...prev, chatThreads: {} }));
  }, []);

  // --- Model Usage Window Tracking ---
  const recordModelUsage = useCallback(
    (entry: {
      provider: AIProviderId;
      modelId: string;
      promptTokens: number;
      completionTokens: number;
      latencyMs: number;
      rateLimitRequests?: number;
      rateLimitRemainingRequests?: number;
      rateLimitResetRequests?: string;
      rateLimitTokens?: number;
      rateLimitRemainingTokens?: number;
    }) => {
      const todayKey = offsetDate(0);
      const key = `${entry.provider}::${entry.modelId}`;
      const pTok = Math.max(0, Math.round(entry.promptTokens));
      const cTok = Math.max(0, Math.round(entry.completionTokens));
      const nowIso = new Date().toISOString();

      setState((prev) => {
        const cur = prev.modelUsage[key];
        const sameDay = cur?.dayKey === todayKey;
        const nextStat: ModelUsageStats = {
          modelId: entry.modelId,
          provider: entry.provider,
          dayKey: todayKey,
          requestsToday: (sameDay ? cur.requestsToday : 0) + 1,
          requestsTotal: (cur?.requestsTotal ?? 0) + 1,
          inputTokensToday: (sameDay ? cur.inputTokensToday : 0) + pTok,
          outputTokensToday: (sameDay ? cur.outputTokensToday : 0) + cTok,
          totalTokensAllTime: (cur?.totalTokensAllTime ?? 0) + pTok + cTok,
          lastPromptTokens: pTok,
          lastCompletionTokens: cTok,
          lastLatencyMs: Math.max(0, Math.round(entry.latencyMs)),
          lastUsedAt: nowIso,
          rateLimitRequests: entry.rateLimitRequests ?? cur?.rateLimitRequests,
          rateLimitRemainingRequests:
            entry.rateLimitRemainingRequests ?? cur?.rateLimitRemainingRequests,
          rateLimitResetRequests:
            entry.rateLimitResetRequests ?? cur?.rateLimitResetRequests,
          rateLimitTokens: entry.rateLimitTokens ?? cur?.rateLimitTokens,
          rateLimitRemainingTokens:
            entry.rateLimitRemainingTokens ?? cur?.rateLimitRemainingTokens,
        };
        return {
          ...prev,
          modelUsage: {
            ...prev.modelUsage,
            [key]: nextStat,
          },
        };
      });
    },
    [],
  );

  const resetModelUsage = useCallback(() => {
    setState((prev) => ({ ...prev, modelUsage: {} }));
  }, []);

  // --- Settings & Data Portability ---
  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const exportSnapshot = useCallback((): AppDataSnapshot => {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      shoppingLists: state.shoppingLists,
      shoppingItems: state.shoppingItems,
      todos: state.todos,
      transactions: state.transactions,
      contacts: state.contacts,
      agents: state.agents,
      chatThreads: state.chatThreads,
      modelUsage: state.modelUsage,
      settings: state.settings,
    };
  }, [state]);

  const importSnapshot = useCallback((rawJson: string): { ok: boolean; message: string } => {
    try {
      const parsed = JSON.parse(rawJson) as Partial<AppDataSnapshot>;
      if (!Array.isArray(parsed.shoppingLists) || !Array.isArray(parsed.contacts)) {
        return { ok: false, message: 'Backup file format is invalid.' };
      }
      setState((prev) => ({
        version: 1,
        shoppingLists:
          parsed.shoppingLists!.length > 0 ? parsed.shoppingLists! : prev.shoppingLists,
        shoppingItems: Array.isArray(parsed.shoppingItems) ? parsed.shoppingItems : [],
        todos: Array.isArray(parsed.todos) ? parsed.todos : prev.todos,
        transactions: Array.isArray(parsed.transactions)
          ? parsed.transactions
          : prev.transactions,
        contacts: parsed.contacts!,
        agents:
          Array.isArray(parsed.agents) && parsed.agents.length > 0
            ? parsed.agents
            : prev.agents,
        chatThreads:
          parsed.chatThreads && typeof parsed.chatThreads === 'object'
            ? parsed.chatThreads
            : prev.chatThreads,
        modelUsage:
          parsed.modelUsage && typeof parsed.modelUsage === 'object'
            ? parsed.modelUsage
            : prev.modelUsage,
        settings: { ...prev.settings, ...(parsed.settings ?? {}) },
      }));
      return { ok: true, message: 'Backup restored successfully.' };
    } catch {
      return { ok: false, message: 'Could not read JSON backup file.' };
    }
  }, []);

  const clearSampleData = useCallback(() => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      shoppingLists: [{ id: 'list_main', name: 'Groceries', createdAt: now }],
      shoppingItems: [],
      todos: [],
      transactions: [],
      contacts: [],
    }));
  }, []);

  return {
    shoppingLists: state.shoppingLists,
    shoppingItems: state.shoppingItems,
    todos: state.todos,
    transactions: state.transactions,
    contacts: state.contacts,
    agents: state.agents,
    chatThreads: state.chatThreads,
    modelUsage: state.modelUsage,
    settings: state.settings,
    addShoppingList,
    deleteShoppingList,
    addShoppingItem,
    updateShoppingItem,
    toggleShoppingItem,
    deleteShoppingItem,
    clearCheckedItems,
    uncheckAllItems,
    addTodo,
    updateTodo,
    toggleTodo,
    deleteTodo,
    clearCompletedTodos,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    addContact,
    updateContact,
    deleteContact,
    togglePinContact,
    addContactInteraction,
    deleteContactInteraction,
    addAgent,
    updateAgent,
    deleteAgent,
    addAgentTrainingRule,
    removeAgentTrainingRule,
    appendChatMessage,
    clearChatThread,
    clearAllChatThreads,
    recordModelUsage,
    resetModelUsage,
    updateSettings,
    exportSnapshot,
    importSnapshot,
    clearSampleData,
  };
}

export type AppStore = ReturnType<typeof useAppStore>;
