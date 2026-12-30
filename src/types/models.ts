export type AppModuleId = 'shopping' | 'todos' | 'crm' | 'duo-split' | 'settings';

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

export interface AppSettings {
  theme: ThemePreference;
  defaultModule: 'shopping' | 'todos' | 'crm' | 'duo-split';
  compactDensity: boolean;
  showCheckedItems: boolean;
}

export interface AppDataSnapshot {
  version: number;
  exportedAt: string;
  shoppingLists: ShoppingList[];
  shoppingItems: ShoppingItem[];
  todos: TodoItem[];
  contacts: ArmyContact[];
  settings: AppSettings;
}
