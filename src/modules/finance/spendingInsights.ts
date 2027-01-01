import { CURRENCY_SYMBOLS, type CurrencyCode, type Transaction } from '../../types/models';

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  count: number;
  sharePercent: number;
}

export interface SavingTip {
  id: string;
  tone: 'positive' | 'caution' | 'action';
  title: string;
  detail: string;
  potentialMonthlySavings?: number;
}

export interface MonthlyFinanceReport {
  monthKey: string;
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  savingsRatePercent: number | null;
  recurringExpenses: number;
  breakdown: CategoryBreakdownItem[];
  tips: SavingTip[];
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const sym = CURRENCY_SYMBOLS[currency] ?? '₪';
  const rounded = Math.round(amount * 100) / 100;
  const hasCents = Math.abs(rounded % 1) > 0.001;
  const formatted = Math.abs(rounded).toLocaleString(undefined, {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return rounded < 0 ? `-${sym}${formatted}` : `${sym}${formatted}`;
}

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

const DISCRETIONARY_CATEGORIES = new Set([
  'Food & Dining',
  'Shopping',
  'Entertainment',
  'Subscriptions',
  'Other',
]);

/**
 * Generates real, data-driven spending breakdowns and concrete savings advice
 * directly from the user's logged transactions for the selected month.
 */
export function computeMonthlyReport(
  allTransactions: Transaction[],
  monthKey: string,
  currency: CurrencyCode,
  savingsTargetPercent = 20,
): MonthlyFinanceReport {
  const monthTxns = allTransactions.filter((t) => getMonthKey(t.date) === monthKey);
  const prevMonthKey = shiftMonthKey(monthKey, -1);
  const prevExpenses = allTransactions
    .filter((t) => t.type === 'expense' && getMonthKey(t.date) === prevMonthKey)
    .reduce((sum, t) => sum + t.amount, 0);

  let totalIncome = 0;
  let totalExpenses = 0;
  let recurringExpenses = 0;

  const byCategory = new Map<string, { amount: number; count: number }>();

  for (const txn of monthTxns) {
    if (txn.type === 'income') {
      totalIncome += txn.amount;
    } else {
      totalExpenses += txn.amount;
      if (txn.recurring) recurringExpenses += txn.amount;
      const cur = byCategory.get(txn.category) ?? { amount: 0, count: 0 };
      cur.amount += txn.amount;
      cur.count += 1;
      byCategory.set(txn.category, cur);
    }
  }

  const netBalance = totalIncome - totalExpenses;
  const savingsRatePercent =
    totalIncome > 0 ? Math.round((netBalance / totalIncome) * 100) : null;

  const breakdown: CategoryBreakdownItem[] = Array.from(byCategory.entries())
    .map(([category, data]) => ({
      category,
      amount: Math.round(data.amount * 100) / 100,
      count: data.count,
      sharePercent:
        totalExpenses > 0 ? Math.round((data.amount / totalExpenses) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const tips: SavingTip[] = [];

  if (monthTxns.length === 0) {
    tips.push({
      id: 'tip_empty',
      tone: 'action',
      title: 'Start logging this month',
      detail:
        'Add your income and daily purchases to unlock personalized spending breakdowns and exact savings estimates.',
    });
    return {
      monthKey,
      totalIncome,
      totalExpenses,
      netBalance,
      savingsRatePercent,
      recurringExpenses,
      breakdown,
      tips,
    };
  }

  // 1. Overspending alert
  if (totalIncome > 0 && totalExpenses > totalIncome) {
    const deficit = totalExpenses - totalIncome;
    tips.push({
      id: 'tip_deficit',
      tone: 'caution',
      title: `Spending is ${formatMoney(deficit, currency)} over income`,
      detail: `Pause non-essential purchases this month and review your top category (${
        breakdown[0]?.category ?? 'Expenses'
      }) to bring cash flow back to positive.`,
      potentialMonthlySavings: Math.round(deficit),
    });
  }

  // 2. Top discretionary trim recommendation
  const topDiscretionary = breakdown.find((b) =>
    DISCRETIONARY_CATEGORIES.has(b.category),
  );
  if (topDiscretionary && topDiscretionary.amount >= 80) {
    const trim20 = Math.round(topDiscretionary.amount * 0.2);
    const yearly = trim20 * 12;
    tips.push({
      id: 'tip_top_discretionary',
      tone: 'action',
      title: `Trim ${topDiscretionary.category} by 20%`,
      detail: `You've spent ${formatMoney(topDiscretionary.amount, currency)} (${
        topDiscretionary.sharePercent
      }% of expenses) across ${topDiscretionary.count} ${
        topDiscretionary.count === 1 ? 'entry' : 'entries'
      }. Cutting 20% frees ${formatMoney(trim20, currency)}/mo (${formatMoney(
        yearly,
        currency,
      )}/yr).`,
      potentialMonthlySavings: trim20,
    });
  }

  // 3. Dining vs. Groceries ratio insight
  const dining = byCategory.get('Food & Dining');
  const groceries = byCategory.get('Groceries');
  if (dining && dining.amount >= 100) {
    if (!groceries || dining.amount >= groceries.amount * 0.35) {
      const shiftSave = Math.round(dining.amount * 0.35);
      tips.push({
        id: 'tip_dining_vs_grocery',
        tone: 'action',
        title: 'Shift takeout & café runs to groceries',
        detail: `Food & Dining is at ${formatMoney(dining.amount, currency)}${
          groceries ? ` vs ${formatMoney(groceries.amount, currency)} on groceries` : ''
        }. Swapping just 2 takeout orders a week for home prep typically saves ~${formatMoney(
          shiftSave,
          currency,
        )}/mo.`,
        potentialMonthlySavings: shiftSave,
      });
    }
  }

  // 4. Recurring / fixed commitments audit
  if (recurringExpenses > 0 && totalIncome > 0) {
    const fixedPct = Math.round((recurringExpenses / totalIncome) * 100);
    if (fixedPct >= 45) {
      tips.push({
        id: 'tip_fixed_high',
        tone: 'caution',
        title: `${fixedPct}% of income is locked in recurring costs`,
        detail: `${formatMoney(
          recurringExpenses,
          currency,
        )} goes to recurring bills & subscriptions. Audit unused subscriptions or negotiate recurring plans to widen your buffer.`,
      });
    } else {
      const subs = byCategory.get('Subscriptions');
      if (subs && subs.amount >= 100) {
        const subSave = Math.round(subs.amount * 0.3);
        tips.push({
          id: 'tip_subs',
          tone: 'action',
          title: 'Review active subscriptions',
          detail: `Subscriptions total ${formatMoney(
            subs.amount,
            currency,
          )}/mo. Canceling or sharing even one unused plan saves ~${formatMoney(
            subSave,
            currency,
          )}/mo.`,
          potentialMonthlySavings: subSave,
        });
      }
    }
  }

  // 5. Savings rate benchmark
  if (savingsRatePercent !== null) {
    if (savingsRatePercent >= savingsTargetPercent) {
      const surplus = Math.round(netBalance);
      tips.push({
        id: 'tip_savings_on_track',
        tone: 'positive',
        title: `On track: ${savingsRatePercent}% savings rate`,
        detail: `You're above your ${savingsTargetPercent}% target with ${formatMoney(
          surplus,
          currency,
        )} net positive. Move part of this surplus to savings right after payday so it stays untouched.`,
      });
    } else if (netBalance >= 0) {
      const targetAmount = Math.round((totalIncome * savingsTargetPercent) / 100);
      const gap = Math.max(0, targetAmount - Math.round(netBalance));
      tips.push({
        id: 'tip_savings_gap',
        tone: 'caution',
        title: `${formatMoney(gap, currency)} away from ${savingsTargetPercent}% savings goal`,
        detail: `Current savings rate is ${savingsRatePercent}%. Setting a weekly cap on your top non-essential categories will close the gap.`,
        potentialMonthlySavings: gap,
      });
    }
  }

  // 6. Month-over-month comparison if prior month exists
  if (prevExpenses > 0 && totalExpenses > 0) {
    const delta = totalExpenses - prevExpenses;
    const pct = Math.round((delta / prevExpenses) * 100);
    if (pct >= 12) {
      tips.push({
        id: 'tip_mom_up',
        tone: 'caution',
        title: `Spending is up ${pct}% vs last month`,
        detail: `You spent ${formatMoney(
          prevExpenses,
          currency,
        )} last month compared to ${formatMoney(
          totalExpenses,
          currency,
        )} so far this month.`,
      });
    } else if (pct <= -10) {
      tips.push({
        id: 'tip_mom_down',
        tone: 'positive',
        title: `Spending is down ${Math.abs(pct)}% vs last month`,
        detail: `Nice discipline — you're ${formatMoney(
          Math.abs(delta),
          currency,
        )} below last month's total.`,
      });
    }
  }

  return {
    monthKey,
    totalIncome: Math.round(totalIncome * 100) / 100,
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    netBalance: Math.round(netBalance * 100) / 100,
    savingsRatePercent,
    recurringExpenses: Math.round(recurringExpenses * 100) / 100,
    breakdown,
    tips,
  };
}
