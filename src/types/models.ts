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

export type AIProviderId = 'gemini' | 'openrouter' | 'custom';

export interface ModelPreset {
  id: string;
  label: string;
  provider: AIProviderId;
  freeTier: boolean;
  note: string;
}

export const MODEL_PRESETS: readonly ModelPreset[] = [
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    provider: 'gemini',
    freeTier: true,
    note: 'Google everyday flagship (free tier)',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    provider: 'gemini',
    freeTier: true,
    note: 'Fastest Google model',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    provider: 'gemini',
    freeTier: true,
    note: 'Gemini 4 free-tier model',
  },
  {
    id: 'openrouter/free',
    label: 'OpenRouter Auto-Free',
    provider: 'openrouter',
    freeTier: true,
    note: 'Auto-picks an active $0 model',
  },
  {
    id: 'z-ai/glm-5.3:free',
    label: 'GLM 5.3 (Free)',
    provider: 'openrouter',
    freeTier: true,
    note: '1M context · strong planning & coding',
  },
  {
    id: 'nvidia/nemotron-3.5-super-vl:free',
    label: 'Nemotron 3.5 Super (Free)',
    provider: 'openrouter',
    freeTier: true,
    note: 'NVIDIA 1M context reasoning',
  },
  {
    id: 'nvidia/nemotron-3.5-lightning:free',
    label: 'Nemotron 3.5 Lightning (Free)',
    provider: 'openrouter',
    freeTier: true,
    note: 'Ultra-fast NVIDIA free model',
  },
  {
    id: 'prime-intellect/intellect-4:free',
    label: 'Intellect-4 (Free)',
    provider: 'openrouter',
    freeTier: true,
    note: 'Deep reasoning · 1M context',
  },
  {
    id: 'moonshotai/kimi-k2.5',
    label: 'Kimi K2.5',
    provider: 'openrouter',
    freeTier: false,
    note: 'OpenRouter (retiring Jan 26, 2027)',
  },
  {
    id: 'moonshotai/kimi-k3',
    label: 'Kimi K3',
    provider: 'openrouter',
    freeTier: false,
    note: 'Moonshot K2.5 successor · 1M context',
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

export interface AppSettings {
  theme: ThemePreference;
  defaultModule: 'shopping' | 'todos' | 'finance' | 'crm' | 'duo-split';
  navPosition: NavPosition;
  compactDensity: boolean;
  showCheckedItems: boolean;
  currency: CurrencyCode;
  savingsTargetPercent: number;
  geminiApiKey: string;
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
  settings: AppSettings;
}
