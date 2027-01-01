import type { AppModuleId } from '../types/models';

export interface AppModuleDefinition {
  id: AppModuleId;
  label: string;
  shortLabel: string;
  description: string;
  /** Only shown on unfolded dual-pane screens */
  dualPaneOnly?: boolean;
  /** Placed in the footer section of the side rail */
  footer?: boolean;
}

/**
 * Central module registry.
 * Future life modules (Tasks, Shifts, Gear, Finance, etc.) register here
 * and automatically integrate into navigation and Duo Split view.
 */
export const APP_MODULES: readonly AppModuleDefinition[] = [
  {
    id: 'shopping',
    label: 'Shopping List',
    shortLabel: 'Shopping',
    description: 'Groceries, base supplies, and quick store check-off',
  },
  {
    id: 'todos',
    label: 'To-Do List',
    shortLabel: 'To-Do',
    description: 'Daily tasks, deadlines, and priority checklist',
  },
  {
    id: 'finance',
    label: 'Money & Expenses',
    shortLabel: 'Money',
    description: 'Income vs. spending breakdown and tailored saving tips',
  },
  {
    id: 'crm',
    label: 'Army CRM',
    shortLabel: 'Contacts',
    description: 'Unit roster, direct comms, follow-ups, and interaction log',
  },
  {
    id: 'duo-split',
    label: 'Duo Split',
    shortLabel: 'Duo',
    description: 'View two modules side by side across the fold',
    dualPaneOnly: true,
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    description: 'Display theme, iPhone Duo posture diagnostics, and backup',
    footer: true,
  },
] as const;
