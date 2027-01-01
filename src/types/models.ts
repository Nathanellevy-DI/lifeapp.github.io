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

export interface AppSettings {
  theme: ThemePreference;
  defaultModule: 'shopping' | 'todos' | 'finance' | 'crm' | 'duo-split';
  navPosition: NavPosition;
  compactDensity: boolean;
  showCheckedItems: boolean;
  currency: CurrencyCode;
  savingsTargetPercent: number;
  geminiApiKey: string;
}

export interface AppDataSnapshot {
  version: number;
  exportedAt: string;
  shoppingLists: ShoppingList[];
  shoppingItems: ShoppingItem[];
  todos: TodoItem[];
  transactions: Transaction[];
  contacts: ArmyContact[];
  settings: AppSettings;
}
