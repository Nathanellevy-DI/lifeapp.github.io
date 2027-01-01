export type AppModuleId =
  | 'shopping'
  | 'todos'
  | 'finance'
  | 'crm'
  | 'duo-split'
  | 'settings';

export type ThemePreference = 'system' | 'light' | 'dark';

export type ShoppingCategory =
  | 'Produce'
  | 'Dairy & Eggs'
  | 'Meat & Deli'
  | 'Pantry'
  | 'Bakery'
  | 'Beverages'
  | 'Household'
  | 'Base & Gear'
  | 'Other';

export const SHOPPING_CATEGORIES: readonly ShoppingCategory[] = [
  'Produce',
  'Dairy & Eggs',
  'Meat & Deli',
  'Bakery',
  'Pantry',
  'Beverages',
  'Household',
  'Base & Gear',
  'Other',
] as const;

export interface ShoppingItem {
  id: string;
  listId: string;
  name: string;
  quantity: string;
  unit: string;
  category: ShoppingCategory;
  note: string;
  checked: boolean;
  priority: 'normal' | 'urgent';
  createdAt: string;
  checkedAt?: string;
}

export interface ShoppingList {
  id: string;
  name: string;
  createdAt: string;
}

export type ContactStatus =
  | 'Active'
  | 'Command'
  | 'Reserve'
  | 'Logistics'
  | 'Medical'
  | 'Standby';

export const CONTACT_STATUSES: readonly ContactStatus[] = [
  'Active',
  'Command',
  'Reserve',
  'Logistics',
  'Medical',
  'Standby',
] as const;

export const ARMY_RANKS: readonly string[] = [
  'Pvt',
  'Cpl',
  'Sgt',
  'SSgt',
  'SFC',
  'MSG',
  'WO',
  '2Lt',
  '1Lt',
  'Capt',
  'Maj',
  'LtCol',
  'Col',
  'Civilian',
] as const;

export type InteractionType = 'call' | 'message' | 'meeting' | 'note';

export interface ContactInteraction {
  id: string;
  type: InteractionType;
  summary: string;
  createdAt: string;
}

export interface ArmyContact {
  id: string;
  fullName: string;
  rank: string;
  unit: string;
  role: string;
  baseLocation: string;
  phone: string;
  secondaryPhone: string;
  email: string;
  callsign: string;
  status: ContactStatus;
  tags: string[];
  notes: string;
  followUpDate: string; // YYYY-MM-DD or ''
  pinned: boolean;
  interactions: ContactInteraction[];
  createdAt: string;
  updatedAt: string;
}

export type TodoCategory = 'Personal' | 'Army' | 'Errands' | 'Admin' | 'Other';

export const TODO_CATEGORIES: readonly TodoCategory[] = [
  'Personal',
  'Army',
  'Errands',
  'Admin',
  'Other',
] as const;

export type TodoPriority = 'low' | 'normal' | 'high';

export interface TodoItem {
  id: string;
  title: string;
  note: string;
  category: TodoCategory;
  priority: TodoPriority;
  dueDate: string; // YYYY-MM-DD or ''
  completed: boolean;
  createdAt: string;
  completedAt?: string;
}

export type CurrencyCode = 'ILS' | 'USD' | 'EUR';

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  ILS: '₪',
  USD: '$',
  EUR: '€',
};

export type TransactionType = 'expense' | 'income';

export type ExpenseCategory =
  | 'Food & Dining'
  | 'Groceries'
  | 'Transport'
  | 'Housing'
  | 'Army & Gear'
  | 'Health & Gym'
  | 'Subscriptions'
  | 'Shopping'
  | 'Entertainment'
  | 'Other';

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Housing',
  'Army & Gear',
  'Health & Gym',
  'Subscriptions',
  'Shopping',
  'Entertainment',
  'Other',
] as const;

export type IncomeCategory =
  | 'Salary'
  | 'Army / Reserve'
  | 'Freelance'
  | 'Gift / Refund'
  | 'Other Income';

export const INCOME_CATEGORIES: readonly IncomeCategory[] = [
  'Salary',
  'Army / Reserve',
  'Freelance',
  'Gift / Refund',
  'Other Income',
] as const;

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  title: string;
  category: string;
  date: string; // YYYY-MM-DD
  note: string;
  recurring: boolean;
  createdAt: string;
}

export type NavPosition = 'auto' | 'right' | 'left' | 'bottom';

export type AIProviderId =
  | 'nvidia'
  | 'omniroute'
  | 'gemini'
  | 'groq'
  | 'openrouter'
  | 'custom';

export interface ModelPreset {
  id: string;
  label: string;
  provider: AIProviderId;
  freeTier: boolean;
  supportsVision?: boolean;
  supportsThinking?: boolean;
  note: string;
}

export const MODEL_PRESETS: readonly ModelPreset[] = [
  // NVIDIA NIM (build.nvidia.com — Vision + Thinking + Free Developer Tier)
  {
    id: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    label: 'Nemotron 3.5 Super VL 120B',
    provider: 'nvidia',
    freeTier: true,
    supportsVision: true,
    supportsThinking: true,
    note: '120B MoE Vision + Thinking · 1M context',
  },
  {
    id: 'nvidia/nemotron-3.5-bolt-e4b',
    label: 'Nemotron 3.5 Bolt E4B',
    provider: 'nvidia',
    freeTier: true,
    supportsThinking: true,
    note: 'Ultra-fast edge thinking model on NVIDIA NIM',
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b',
    label: 'Nemotron 3 Ultra 550B',
    provider: 'nvidia',
    freeTier: true,
    supportsThinking: true,
    note: '550B flagship reasoning on NVIDIA NIM',
  },
  {
    id: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    label: 'Nemotron 3.5 Lightning 30B',
    provider: 'nvidia',
    freeTier: true,
    supportsThinking: true,
    note: 'Ultra-fast NVIDIA MoE model',
  },
  {
    id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
    label: 'Nemotron 3 Nano Omni',
    provider: 'nvidia',
    freeTier: true,
    supportsVision: true,
    supportsThinking: true,
    note: 'Compact multimodal reasoning',
  },
  {
    id: 'moonshotai/kimi-k3.1-pro',
    label: 'Kimi K3.1 Pro (NIM Free)',
    provider: 'nvidia',
    freeTier: true,
    supportsThinking: true,
    note: 'Moonshot Kimi K3.1 Pro on NVIDIA NIM',
  },
  {
    id: 'poolside/laguna-xs-2.1',
    label: 'Laguna XS 2.1 (NIM)',
    provider: 'nvidia',
    freeTier: true,
    note: 'Poolside Laguna on NVIDIA NIM',
  },
  {
    id: 'stepfun-ai/step-5-preview',
    label: 'Step 5 Preview (NIM)',
    provider: 'nvidia',
    freeTier: true,
    note: 'StepFun Step 5 on NVIDIA NIM',
  },

  // OmniRoute Gateway Auto-Combos (cheaper-inference/OmniRoute)
  {
    id: 'auto',
    label: 'OmniRoute Auto',
    provider: 'omniroute',
    freeTier: true,
    supportsVision: true,
    note: 'Balanced smart routing across all connected providers',
  },
  {
    id: 'auto/cheap',
    label: 'OmniRoute Cheap',
    provider: 'omniroute',
    freeTier: true,
    note: 'Prioritizes free & lowest-cost connected providers',
  },
  {
    id: 'auto/smart',
    label: 'OmniRoute Smart',
    provider: 'omniroute',
    freeTier: true,
    supportsVision: true,
    note: 'Quality-first routing across your OmniRoute stack',
  },
  {
    id: 'auto/fast',
    label: 'OmniRoute Fast',
    provider: 'omniroute',
    freeTier: true,
    note: 'Lowest-latency route for instant replies',
  },
  {
    id: 'auto/coding',
    label: 'OmniRoute Coding',
    provider: 'omniroute',
    freeTier: true,
    note: 'Best connected model for code & structured tasks',
  },
  {
    id: 'auto/offline',
    label: 'OmniRoute Capacity',
    provider: 'omniroute',
    freeTier: true,
    note: 'Picks provider with most remaining quota',
  },

  // Google Gemini (Free Tier — Vision + Thinking)
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    provider: 'gemini',
    freeTier: true,
    supportsVision: true,
    note: 'Google everyday flagship (vision + free tier)',
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    provider: 'gemini',
    freeTier: true,
    supportsVision: true,
    note: 'Google Flash free tier',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    provider: 'gemini',
    freeTier: true,
    supportsVision: true,
    note: 'Fastest Google free model',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    provider: 'gemini',
    freeTier: true,
    note: 'Lightweight Google free tier',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    provider: 'gemini',
    freeTier: true,
    supportsVision: true,
    note: 'Gemini 4 free-tier model',
  },

  // Groq (Recurring Daily Free Tier — audited in OmniRoute, browser CORS-ready)
  {
    id: 'openai/gpt-oss-120b',
    label: 'GPT-OSS 120B (Free)',
    provider: 'groq',
    freeTier: true,
    note: 'Ultra-fast 120B reasoning on Groq free tier',
  },
  {
    id: 'qwen/qwen3.8-27b',
    label: 'Qwen 3.8 27B (Free)',
    provider: 'groq',
    freeTier: true,
    note: 'Fast Qwen 3.8 on Groq free daily quota',
  },
  {
    id: 'openai/gpt-oss-20b',
    label: 'GPT-OSS 20B (Free)',
    provider: 'groq',
    freeTier: true,
    note: 'Instant lightweight model on Groq',
  },

  // OpenRouter (Audited Live :free Models from OmniRoute + Kimi, browser CORS-ready)
  {
    id: 'openrouter/free',
    label: 'OpenRouter Auto-Free',
    provider: 'openrouter',
    freeTier: true,
    note: 'Auto-picks an active $0 model',
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    label: 'Nemotron 3.5 Super VL (Free)',
    provider: 'openrouter',
    freeTier: true,
    supportsVision: true,
    supportsThinking: true,
    note: 'Same 120B Vision + Thinking model · CORS-ready',
  },
  {
    id: 'google/gemma-4-31b-it:free',
    label: 'Gemma 4 31B (Free)',
    provider: 'openrouter',
    freeTier: true,
    supportsVision: true,
    note: 'Strong everyday open model (OmniRoute audited)',
  },
  {
    id: 'google/gemma-4-26b-a4b-it:free',
    label: 'Gemma 4 26B A4B (Free)',
    provider: 'openrouter',
    freeTier: true,
    note: 'Fast MoE Gemma 4 (free)',
  },
  {
    id: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    label: 'Nemotron 3 Ultra 550B (Free)',
    provider: 'openrouter',
    freeTier: true,
    supportsThinking: true,
    note: 'Flagship 550B MoE reasoning (free)',
  },
  {
    id: 'nvidia/nemotron-3.5-lightning:free',
    label: 'Nemotron 3.5 Lightning (Free)',
    provider: 'openrouter',
    freeTier: true,
    note: 'Ultra-fast NVIDIA free model',
  },
  {
    id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    label: 'Nemotron 3 Nano Omni (Free)',
    provider: 'openrouter',
    freeTier: true,
    supportsVision: true,
    supportsThinking: true,
    note: 'Compact fast reasoning (free)',
  },
  {
    id: 'baidu/ernie-5.5-flash-preview:free',
    label: 'ERNIE 5.5 Flash (Free)',
    provider: 'openrouter',
    freeTier: true,
    note: 'Fast planning & analysis (free)',
  },
  {
    id: 'recursive/flint-v1.0:free',
    label: 'Recursive Flint (Free)',
    provider: 'openrouter',
    freeTier: true,
    note: 'OmniRoute audited free reasoning model',
  },
  {
    id: 'particle-ai/particle-1:free',
    label: 'Particle-1 (Free)',
    provider: 'openrouter',
    freeTier: true,
    note: 'OmniRoute audited free model',
  },
  {
    id: 'moonshotai/kimi-k2.5',
    label: 'Kimi K2.5',
    provider: 'openrouter',
    freeTier: false,
    supportsVision: true,
    note: 'OpenRouter (retiring Jan 26, 2027)',
  },
  {
    id: 'moonshotai/kimi-k3',
    label: 'Kimi K3',
    provider: 'openrouter',
    freeTier: false,
    supportsVision: true,
    note: 'Moonshot K2.5 successor · 1M context',
  },

  // Custom OpenAI-Compatible (SambaNova, Cerebras, Kilo Gateway, Ollama)
  {
    id: 'gpt-oss-120b',
    label: 'GPT-OSS 120B (SambaNova/Cerebras)',
    provider: 'custom',
    freeTier: true,
    note: 'SambaNova or Cerebras free tier',
  },
  {
    id: 'kilo-auto/free',
    label: 'Kilo Auto Free',
    provider: 'custom',
    freeTier: true,
    note: 'Kilo Gateway free auto-router',
  },
] as const;

export type AgentToolScope = 'finance' | 'shopping' | 'todos' | 'crm';

export interface AgentProfile {
  id: string;
  name: string;
  role: string;
  provider: AIProviderId;
  modelId: string;
  systemPrompt: string;
  trainingRules: string[];
  scopes: AgentToolScope[];
  enabled: boolean;
  createdAt: string;
}

export type VoiceLang = 'en-US' | 'he-IL';

export interface SavedChatLink {
  label: string;
  action: 'navigate' | 'call' | 'whatsapp' | 'copy-feature' | 'github-issue';
  target: string;
}

export interface SavedChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  reasoning?: string;
  imageUrl?: string;
  agentName?: string;
  modelLabel?: string;
  createdAt: string;
  links?: SavedChatLink[];
}

export interface AppSettings {
  theme: ThemePreference;
  defaultModule: 'shopping' | 'todos' | 'finance' | 'crm' | 'duo-split';
  openOnAssistant: boolean;
  voiceLang: VoiceLang;
  voiceAutoSpeak: boolean;
  navPosition: NavPosition;
  compactDensity: boolean;
  showCheckedItems: boolean;
  currency: CurrencyCode;
  savingsTargetPercent: number;
  nvidiaApiKey: string;
  nvidiaBaseUrl: string;
  nvidiaEnableThinking: boolean;
  omniRouteBaseUrl: string;
  omniRouteApiKey: string;
  omniRouteSyncedModels: string[];
  geminiApiKey: string;
  groqApiKey: string;
  openRouterApiKey: string;
  customApiBaseUrl: string;
  customApiKey: string;
}

export interface AppDataSnapshot {
  version: number;
  exportedAt: string;
  shoppingLists: ShoppingList[];
  shoppingItems: ShoppingItem[];
  todos: TodoItem[];
  transactions: Transaction[];
  contacts: ArmyContact[];
  agents: AgentProfile[];
  chatThreads?: Record<string, SavedChatMessage[]>;
  settings: AppSettings;
}
