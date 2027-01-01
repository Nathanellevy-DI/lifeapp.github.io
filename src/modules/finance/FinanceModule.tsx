import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Pencil,
  Plus,
  Repeat,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { DuoLayoutState } from '../../hooks/useDuoLayout';
import type { AppStore } from '../../store/useAppStore';
import { FONT_MONO, FONT_SANS, RADII } from '../../theme/tokens';
import {
  CURRENCY_SYMBOLS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type CurrencyCode,
  type Transaction,
  type TransactionType,
} from '../../types/models';
import {
  computeMonthlyReport,
  formatMoney,
  formatMonthLabel,
  getMonthKey,
  shiftMonthKey,
} from './spendingInsights';

interface FinanceModuleProps {
  store: AppStore;
  layout: DuoLayoutState;
  embeddedCompact?: boolean;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

function offsetDateIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

const CURRENCIES: readonly CurrencyCode[] = ['ILS', 'USD', 'EUR'] as const;

export const FinanceModule: React.FC<FinanceModuleProps> = ({
  store,
  layout,
  embeddedCompact = false,
}) => {
  const { theme } = useTheme();
  const todayIso = getTodayIso();
  const [monthKey, setMonthKey] = useState<string>(() => getMonthKey(todayIso));
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [compactTab, setCompactTab] = useState<'overview' | 'ledger'>('overview');

  // Quick-add composer state
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amountRaw, setAmountRaw] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Food & Dining');
  const [date, setDate] = useState<string>(todayIso);
  const [note, setNote] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [composerExpanded, setComposerExpanded] = useState(false);

  // Edit modal state
  const [editingTxn, setEditingTxn] = useState<Transaction | null>(null);
  const [editAmountRaw, setEditAmountRaw] = useState('');

  const currency = store.settings.currency ?? 'ILS';
  const currencySym = CURRENCY_SYMBOLS[currency] ?? '₪';

  const report = useMemo(
    () =>
      computeMonthlyReport(
        store.transactions,
        monthKey,
        currency,
        store.settings.savingsTargetPercent ?? 20,
      ),
    [store.transactions, monthKey, currency, store.settings.savingsTargetPercent],
  );

  const monthTransactions = useMemo(() => {
    return store.transactions
      .filter((t) => getMonthKey(t.date) === monthKey)
      .filter((t) => (typeFilter === 'all' ? true : t.type === typeFilter))
      .filter((t) => (categoryFilter ? t.category === categoryFilter : true))
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [store.transactions, monthKey, typeFilter, categoryFilter]);

  const activeCategories =
    txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleSwitchTxType = (next: TransactionType) => {
    setTxType(next);
    if (next === 'income') {
      if (!(INCOME_CATEGORIES as readonly string[]).includes(category)) {
        setCategory('Salary');
      }
    } else {
      if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) {
        setCategory('Food & Dining');
      }
    }
  };

  const handleCycleCurrency = () => {
    const idx = CURRENCIES.indexOf(currency);
    const next = CURRENCIES[(idx + 1) % CURRENCIES.length];
    store.updateSettings({ currency: next });
  };

  const handleAddTransaction = () => {
    const parsedAmount = parseFloat(amountRaw.replace(/,/g, '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    const finalTitle = title.trim() || category;

    store.addTransaction({
      type: txType,
      amount: parsedAmount,
      title: finalTitle,
      category,
      date: date.trim() || todayIso,
      note,
      recurring,
    });

    // Make sure user sees the month they logged to
    const loggedMonth = getMonthKey(date.trim() || todayIso);
    if (loggedMonth !== monthKey) {
      setMonthKey(loggedMonth);
    }

    setAmountRaw('');
    setTitle('');
    setNote('');
    setRecurring(false);
  };

  const openEdit = (txn: Transaction) => {
    setEditingTxn(txn);
    setEditAmountRaw(String(txn.amount));
  };

  const useSplitView = layout.isDualPane && !embeddedCompact;

  const spentRatio =
    report.totalIncome > 0
      ? Math.min(1, report.totalExpenses / report.totalIncome)
      : report.totalExpenses > 0
        ? 1
        : 0;

  // --- Shared Sub-renderers ---
  const renderMonthBar = () => (
    <View style={styles.monthBar}>
      <View
        style={[
          styles.monthStepper,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => {
            setMonthKey((m) => shiftMonthKey(m, -1));
            setCategoryFilter(null);
          }}
          style={styles.monthArrowBtn}
        >
          <ChevronLeft size={16} color={theme.inkSecondary} strokeWidth={2} />
        </Pressable>
        <Text style={[styles.monthLabel, { color: theme.ink }]}>
          {formatMonthLabel(monthKey)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          onPress={() => {
            setMonthKey((m) => shiftMonthKey(m, 1));
            setCategoryFilter(null);
          }}
          style={styles.monthArrowBtn}
        >
          <ChevronRight size={16} color={theme.inkSecondary} strokeWidth={2} />
        </Pressable>
      </View>

      <Pressable
        nativeID="finance-currency-btn"
        accessibilityRole="button"
        accessibilityLabel="Switch currency"
        onPress={handleCycleCurrency}
        style={({ pressed }) => [
          styles.currencyChip,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <Text style={[styles.currencyChipText, { color: theme.ink }]}>
          {currencySym} {currency}
        </Text>
      </Pressable>
    </View>
  );

  const renderSummaryCard = () => {
    const netPositive = report.netBalance >= 0;
    return (
      <View
        style={[
          styles.summaryCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.summaryTopRow}>
          <View>
            <Text style={[styles.summaryKicker, { color: theme.inkMuted }]}>
              NET BALANCE
            </Text>
            <Text
              style={[
                styles.netAmount,
                { color: netPositive ? theme.accentText : theme.danger },
              ]}
            >
              {netPositive && report.netBalance > 0 ? '+' : ''}
              {formatMoney(report.netBalance, currency)}
            </Text>
          </View>

          {report.savingsRatePercent !== null && (
            <View
              style={[
                styles.savingsPill,
                {
                  backgroundColor:
                    report.savingsRatePercent >= (store.settings.savingsTargetPercent ?? 20)
                      ? theme.accentSoft
                      : report.savingsRatePercent >= 0
                        ? theme.amberSoft
                        : theme.dangerSoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.savingsPillText,
                  {
                    color:
                      report.savingsRatePercent >=
                      (store.settings.savingsTargetPercent ?? 20)
                        ? theme.accentText
                        : report.savingsRatePercent >= 0
                          ? theme.amberText
                          : theme.danger,
                  },
                ]}
              >
                {report.savingsRatePercent}% saved
              </Text>
            </View>
          )}
        </View>

        {/* Cashflow bar */}
        <View
          style={[
            styles.cashflowTrack,
            { backgroundColor: theme.surfaceSubtle },
          ]}
        >
          <View
            style={[
              styles.cashflowFill,
              {
                width: `${Math.round(spentRatio * 100)}%`,
                backgroundColor:
                  report.totalExpenses > report.totalIncome && report.totalIncome > 0
                    ? theme.danger
                    : theme.accent,
              },
            ]}
          />
        </View>

        <View style={styles.inOutGrid}>
          <View style={styles.inOutCell}>
            <View style={styles.inOutLabelRow}>
              <ArrowDownLeft size={13} color={theme.accentText} strokeWidth={2.2} />
              <Text style={[styles.inOutLabel, { color: theme.inkMuted }]}>
                Coming In
              </Text>
            </View>
            <Text style={[styles.inOutValue, { color: theme.ink }]}>
              {formatMoney(report.totalIncome, currency)}
            </Text>
          </View>

          <View
            style={[
              styles.inOutDivider,
              { backgroundColor: theme.border },
            ]}
          />

          <View style={styles.inOutCell}>
            <View style={styles.inOutLabelRow}>
              <ArrowUpRight size={13} color={theme.amberText} strokeWidth={2.2} />
              <Text style={[styles.inOutLabel, { color: theme.inkMuted }]}>
                Going Out
              </Text>
            </View>
            <Text style={[styles.inOutValue, { color: theme.ink }]}>
              {formatMoney(report.totalExpenses, currency)}
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderComposer = (alwaysExpanded: boolean) => {
    const showDetails = alwaysExpanded || composerExpanded;
    const validAmount =
      Number.isFinite(parseFloat(amountRaw.replace(/,/g, '.'))) &&
      parseFloat(amountRaw.replace(/,/g, '.')) > 0;

    return (
      <View
        style={[
          styles.composerCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {/* Expense / Income switcher */}
        <View
          style={[
            styles.typeToggleRow,
            { borderBottomColor: theme.border },
          ]}
        >
          <Pressable
            nativeID="finance-type-expense"
            onPress={() => handleSwitchTxType('expense')}
            style={[
              styles.typeToggleBtn,
              {
                backgroundColor:
                  txType === 'expense' ? theme.ink : 'transparent',
              },
            ]}
          >
            <Text
              style={[
                styles.typeToggleText,
                { color: txType === 'expense' ? theme.bg : theme.inkSecondary },
              ]}
            >
              Expense
            </Text>
          </Pressable>

          <Pressable
            nativeID="finance-type-income"
            onPress={() => handleSwitchTxType('income')}
            style={[
              styles.typeToggleBtn,
              {
                backgroundColor:
                  txType === 'income' ? theme.accent : 'transparent',
              },
            ]}
          >
            <Text
              style={[
                styles.typeToggleText,
                {
                  color:
                    txType === 'income' ? theme.accentInk : theme.inkSecondary,
                },
              ]}
            >
              Income
            </Text>
          </Pressable>
        </View>

        {/* Amount + Description + Submit */}
        <View style={styles.composerInputRow}>
          <View
            style={[
              styles.amountFieldWrap,
              {
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.amountPrefix, { color: theme.inkMuted }]}>
              {currencySym}
            </Text>
            <TextInput
              nativeID="finance-amount-input"
              value={amountRaw}
              onChangeText={setAmountRaw}
              onSubmitEditing={handleAddTransaction}
              placeholder="0"
              placeholderTextColor={theme.inkMuted}
              keyboardType="decimal-pad"
              style={[styles.amountInput, { color: theme.ink }]}
            />
          </View>

          <TextInput
            nativeID="finance-title-input"
            value={title}
            onChangeText={setTitle}
            onSubmitEditing={handleAddTransaction}
            placeholder={txType === 'income' ? 'Source (e.g. Salary)' : 'What for?'}
            placeholderTextColor={theme.inkMuted}
            dir="auto"
            style={[styles.titleInput, { color: theme.ink }]}
          />

          {!alwaysExpanded && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Transaction details"
              onPress={() => setComposerExpanded((p) => !p)}
              style={({ pressed }) => [
                styles.composerIconBtn,
                {
                  backgroundColor: composerExpanded
                    ? theme.accentSoft
                    : theme.surfaceSubtle,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <SlidersHorizontal
                size={15}
                color={composerExpanded ? theme.accentText : theme.inkSecondary}
                strokeWidth={1.85}
              />
            </Pressable>
          )}

          <Pressable
            nativeID="finance-add-submit-btn"
            accessibilityRole="button"
            accessibilityLabel="Add transaction"
            onPress={handleAddTransaction}
            style={({ pressed }) => [
              styles.composerSubmitBtn,
              {
                backgroundColor: validAmount
                  ? theme.accent
                  : theme.surfaceSubtle,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Plus
              size={18}
              color={validAmount ? theme.accentInk : theme.inkMuted}
              strokeWidth={2.2}
            />
          </Pressable>
        </View>

        {showDetails && (
          <View
            style={[styles.composerDetails, { borderTopColor: theme.border }]}
          >
            {/* Category strip */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.horizontalScroll}
              contentContainerStyle={styles.chipRow}
            >
              {activeCategories.map((cat) => {
                const active = category === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setCategory(cat)}
                    style={[
                      styles.miniPill,
                      {
                        backgroundColor: active
                          ? theme.accentSoft
                          : theme.surfaceSubtle,
                        borderColor: active ? theme.accent : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniPillText,
                        {
                          color: active ? theme.accentText : theme.inkSecondary,
                          fontWeight: active ? '600' : '500',
                        },
                      ]}
                    >
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Date + Recurring */}
            <View style={styles.dateRecurRow}>
              <Pressable
                onPress={() => setDate(todayIso)}
                style={[
                  styles.miniPill,
                  {
                    backgroundColor:
                      date === todayIso ? theme.accentSoft : theme.surfaceSubtle,
                    borderColor:
                      date === todayIso ? theme.accent : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.miniPillText,
                    {
                      color:
                        date === todayIso ? theme.accentText : theme.inkSecondary,
                    },
                  ]}
                >
                  Today
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setDate(offsetDateIso(-1))}
                style={[
                  styles.miniPill,
                  {
                    backgroundColor:
                      date === offsetDateIso(-1)
                        ? theme.accentSoft
                        : theme.surfaceSubtle,
                    borderColor:
                      date === offsetDateIso(-1) ? theme.accent : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.miniPillText,
                    {
                      color:
                        date === offsetDateIso(-1)
                          ? theme.accentText
                          : theme.inkSecondary,
                    },
                  ]}
                >
                  Yesterday
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setRecurring((r) => !r)}
                style={[
                  styles.miniPill,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: recurring
                      ? theme.amberSoft
                      : theme.surfaceSubtle,
                    borderColor: recurring ? theme.amber : 'transparent',
                  },
                ]}
              >
                <Repeat
                  size={12}
                  color={recurring ? theme.amberText : theme.inkMuted}
                  strokeWidth={2}
                />
                <Text
                  style={[
                    styles.miniPillText,
                    { color: recurring ? theme.amberText : theme.inkSecondary },
                  ]}
                >
                  Recurring
                </Text>
              </Pressable>
            </View>

            <TextInput
              value={note}
              onChangeText={setNote}
              onSubmitEditing={handleAddTransaction}
              placeholder="Optional note..."
              placeholderTextColor={theme.inkMuted}
              dir="auto"
              style={[
                styles.noteInput,
                {
                  color: theme.ink,
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.border,
                },
              ]}
            />
          </View>
        )}
      </View>
    );
  };

  const renderBreakdownCard = () => (
    <View style={styles.sectionBlock}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
          WHERE YOUR MONEY GOES
        </Text>
        {categoryFilter && (
          <Pressable
            onPress={() => setCategoryFilter(null)}
            style={[
              styles.clearFilterChip,
              { backgroundColor: theme.accentSoft },
            ]}
          >
            <Text
              style={[styles.clearFilterText, { color: theme.accentText }]}
            >
              {categoryFilter}
            </Text>
            <X size={11} color={theme.accentText} strokeWidth={2.2} />
          </Pressable>
        )}
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {report.breakdown.length === 0 ? (
          <View style={styles.emptyInner}>
            <Text style={[styles.emptySub, { color: theme.inkSecondary }]}>
              No expenses recorded for {formatMonthLabel(monthKey)} yet.
            </Text>
          </View>
        ) : (
          report.breakdown.map((row, idx) => {
            const isSelected = categoryFilter === row.category;
            const isLast = idx === report.breakdown.length - 1;
            const isTop = idx === 0;
            return (
              <Pressable
                key={row.category}
                onPress={() =>
                  setCategoryFilter(isSelected ? null : row.category)
                }
                style={({ pressed }) => [
                  styles.breakdownRow,
                  {
                    backgroundColor: isSelected
                      ? theme.accentSoft
                      : 'transparent',
                    borderBottomColor: isLast ? 'transparent' : theme.border,
                    borderBottomWidth: isLast ? 0 : 1,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <View style={styles.breakdownTopLine}>
                  <View style={styles.breakdownLeft}>
                    <Text
                      numberOfLines={1}
                      style={[styles.breakdownCategory, { color: theme.ink }]}
                    >
                      {row.category}
                    </Text>
                    <Text
                      style={[styles.breakdownCount, { color: theme.inkMuted }]}
                    >
                      {row.count}×
                    </Text>
                  </View>
                  <View style={styles.breakdownRight}>
                    <Text
                      style={[
                        styles.breakdownAmount,
                        { color: theme.ink },
                      ]}
                    >
                      {formatMoney(row.amount, currency)}
                    </Text>
                    <Text
                      style={[
                        styles.breakdownPct,
                        { color: theme.inkSecondary },
                      ]}
                    >
                      {row.sharePercent}%
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.barTrack,
                    { backgroundColor: theme.surfaceSubtle },
                  ]}
                >
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.max(4, row.sharePercent)}%`,
                        backgroundColor: isTop ? theme.accent : theme.inkMuted,
                      },
                    ]}
                  />
                </View>
              </Pressable>
            );
          })
        )}
      </View>
    </View>
  );

  const renderSavingTipsCard = () => (
    <View style={styles.sectionBlock}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.kickerIconRow}>
          <Lightbulb size={13} color={theme.amberText} strokeWidth={2} />
          <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
            SAVING TIPS &amp; INSIGHTS
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {report.tips.map((tip, idx) => {
          const isLast = idx === report.tips.length - 1;
          const barColor =
            tip.tone === 'positive'
              ? theme.accent
              : tip.tone === 'caution'
                ? theme.amber
                : theme.inkSecondary;

          return (
            <View
              key={tip.id}
              style={[
                styles.tipRow,
                {
                  borderBottomColor: isLast ? 'transparent' : theme.border,
                  borderBottomWidth: isLast ? 0 : 1,
                },
              ]}
            >
              <View style={[styles.tipAccentBar, { backgroundColor: barColor }]} />
              <View style={styles.tipBody}>
                <View style={styles.tipTitleLine}>
                  <Text style={[styles.tipTitle, { color: theme.ink }]}>
                    {tip.title}
                  </Text>
                  {tip.potentialMonthlySavings !== undefined &&
                    tip.potentialMonthlySavings > 0 && (
                      <View
                        style={[
                          styles.tipSaveBadge,
                          { backgroundColor: theme.accentSoft },
                        ]}
                      >
                        <Text
                          style={[
                            styles.tipSaveText,
                            { color: theme.accentText },
                          ]}
                        >
                          Save ~{formatMoney(tip.potentialMonthlySavings, currency)}/mo
                        </Text>
                      </View>
                    )}
                </View>
                <Text style={[styles.tipDetail, { color: theme.inkSecondary }]}>
                  {tip.detail}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );

  const renderLedgerCard = () => (
    <View style={styles.sectionBlock}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
          TRANSACTIONS ({monthTransactions.length})
        </Text>
        <View style={styles.ledgerFilterRow}>
          {(['all', 'expense', 'income'] as const).map((f) => {
            const active = typeFilter === f;
            return (
              <Pressable
                key={f}
                onPress={() => setTypeFilter(f)}
                style={[
                  styles.ledgerFilterPill,
                  {
                    backgroundColor: active ? theme.ink : theme.surface,
                    borderColor: active ? theme.ink : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.ledgerFilterText,
                    { color: active ? theme.bg : theme.inkSecondary },
                  ]}
                >
                  {f === 'all' ? 'All' : f === 'expense' ? 'Out' : 'In'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        {monthTransactions.length === 0 ? (
          <View style={styles.emptyInner}>
            <Text style={[styles.emptySub, { color: theme.inkSecondary }]}>
              No matching transactions in {formatMonthLabel(monthKey)}.
            </Text>
          </View>
        ) : (
          monthTransactions.map((txn, idx) => {
            const isLast = idx === monthTransactions.length - 1;
            const isIncome = txn.type === 'income';
            return (
              <View
                key={txn.id}
                style={[
                  styles.txnRow,
                  {
                    borderBottomColor: isLast ? 'transparent' : theme.border,
                    borderBottomWidth: isLast ? 0 : 1,
                  },
                ]}
              >
                <View style={styles.txnLeft}>
                  <View style={styles.txnTitleLine}>
                    <Text
                      dir="auto"
                      numberOfLines={1}
                      style={[styles.txnTitle, { color: theme.ink }]}
                    >
                      {txn.title}
                    </Text>
                    {txn.recurring && (
                      <Repeat size={11} color={theme.inkMuted} strokeWidth={2} />
                    )}
                  </View>
                  <View style={styles.txnMetaLine}>
                    <Text style={[styles.txnDate, { color: theme.inkMuted }]}>
                      {txn.date.slice(5)}
                    </Text>
                    <View
                      style={[
                        styles.catBadge,
                        { backgroundColor: theme.badgeNeutralBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.catBadgeText,
                          { color: theme.badgeNeutralText },
                        ]}
                      >
                        {txn.category}
                      </Text>
                    </View>
                    {!!txn.note && (
                      <Text
                        dir="auto"
                        numberOfLines={1}
                        style={[styles.txnNote, { color: theme.inkMuted }]}
                      >
                        {txn.note}
                      </Text>
                    )}
                  </View>
                </View>

                <View style={styles.txnRight}>
                  <Text
                    style={[
                      styles.txnAmount,
                      { color: isIncome ? theme.accentText : theme.ink },
                    ]}
                  >
                    {isIncome ? '+' : '-'}
                    {formatMoney(txn.amount, currency)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${txn.title}`}
                    onPress={() => openEdit(txn)}
                    style={styles.rowIconBtn}
                  >
                    <Pencil size={13} color={theme.inkMuted} strokeWidth={1.9} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${txn.title}`}
                    onPress={() => store.deleteTransaction(txn.id)}
                    style={styles.rowIconBtn}
                  >
                    <Trash2 size={13} color={theme.inkMuted} strokeWidth={1.9} />
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </View>
    </View>
  );

  const renderEditModal = () => {
    if (!editingTxn) return null;
    const cats =
      editingTxn.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    return (
      <View style={styles.modalBackdrop}>
        <Pressable
          style={styles.modalScrim}
          onPress={() => setEditingTxn(null)}
        />
        <View
          style={[
            styles.modalSheet,
            { backgroundColor: theme.surface, borderColor: theme.borderStrong },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: theme.ink }]}>
              Edit Transaction
            </Text>
            <Pressable
              onPress={() => setEditingTxn(null)}
              style={styles.rowIconBtn}
            >
              <X size={18} color={theme.inkSecondary} strokeWidth={2} />
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
              Description
            </Text>
            <TextInput
              value={editingTxn.title}
              onChangeText={(val) => setEditingTxn({ ...editingTxn, title: val })}
              dir="auto"
              style={[
                styles.modalInput,
                {
                  color: theme.ink,
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.border,
                },
              ]}
            />

            <View style={styles.modalRowTwo}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
                  Amount ({currencySym})
                </Text>
                <TextInput
                  value={editAmountRaw}
                  onChangeText={setEditAmountRaw}
                  keyboardType="decimal-pad"
                  style={[
                    styles.modalInput,
                    {
                      color: theme.ink,
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      fontFamily: FONT_MONO,
                    },
                  ]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
                  Date
                </Text>
                <TextInput
                  value={editingTxn.date}
                  onChangeText={(val) =>
                    setEditingTxn({ ...editingTxn, date: val })
                  }
                  style={[
                    styles.modalInput,
                    {
                      color: theme.ink,
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      fontFamily: FONT_MONO,
                    },
                  ]}
                />
              </View>
            </View>

            <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
              Category
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.horizontalScroll}
              contentContainerStyle={styles.chipRow}
            >
              {cats.map((cat) => {
                const active = editingTxn.category === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() =>
                      setEditingTxn({ ...editingTxn, category: cat })
                    }
                    style={[
                      styles.miniPill,
                      {
                        backgroundColor: active
                          ? theme.accentSoft
                          : theme.surfaceSubtle,
                        borderColor: active ? theme.accent : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniPillText,
                        { color: active ? theme.accentText : theme.inkSecondary },
                      ]}
                    >
                      {cat}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
              Note
            </Text>
            <TextInput
              value={editingTxn.note}
              onChangeText={(val) => setEditingTxn({ ...editingTxn, note: val })}
              dir="auto"
              style={[
                styles.modalInput,
                {
                  color: theme.ink,
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.border,
                },
              ]}
            />

            <View style={styles.modalActionsRow}>
              <Pressable
                onPress={() =>
                  setEditingTxn({
                    ...editingTxn,
                    recurring: !editingTxn.recurring,
                  })
                }
                style={[
                  styles.miniPill,
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: editingTxn.recurring
                      ? theme.amberSoft
                      : theme.surfaceSubtle,
                    borderColor: editingTxn.recurring
                      ? theme.amber
                      : theme.border,
                  },
                ]}
              >
                <Repeat
                  size={12}
                  color={
                    editingTxn.recurring ? theme.amberText : theme.inkSecondary
                  }
                  strokeWidth={2}
                />
                <Text
                  style={[
                    styles.miniPillText,
                    {
                      color: editingTxn.recurring
                        ? theme.amberText
                        : theme.inkSecondary,
                    },
                  ]}
                >
                  Recurring
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  const parsed = parseFloat(editAmountRaw.replace(/,/g, '.'));
                  if (Number.isFinite(parsed) && parsed > 0) {
                    store.updateTransaction(editingTxn.id, {
                      title: editingTxn.title.trim() || editingTxn.category,
                      amount: parsed,
                      category: editingTxn.category,
                      date: editingTxn.date.trim() || todayIso,
                      note: editingTxn.note.trim(),
                      recurring: editingTxn.recurring,
                    });
                  }
                  setEditingTxn(null);
                }}
                style={[
                  styles.savePrimaryBtn,
                  { backgroundColor: theme.accent },
                ]}
              >
                <Text style={[styles.savePrimaryText, { color: theme.accentInk }]}>
                  Save changes
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  };

  // --- UNFOLDED DUAL-PANE VIEW (890 x 626) ---
  if (useSplitView) {
    return (
      <View style={[styles.dualRoot, { backgroundColor: theme.bg }]}>
        {/* Left Pane — Summary + Quick-Add Composer, ending cleanly at ~445px fold */}
        <View
          style={[
            styles.leftPane,
            { width: layout.leftPaneWidth, backgroundColor: theme.bg },
          ]}
        >
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.paneScrollPad}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.paneHeader}>
              <View>
                <Text
                  role="heading"
                  style={[styles.pageTitle, { color: theme.ink }]}
                >
                  Money
                </Text>
                <Text style={[styles.subtitle, { color: theme.inkSecondary }]}>
                  Income vs. spending &amp; saving insights
                </Text>
              </View>
            </View>

            {renderMonthBar()}
            <View style={{ height: 12 }} />
            {renderSummaryCard()}
            <View style={{ height: 14 }} />
            <Text
              style={[
                styles.sectionKicker,
                { color: theme.inkMuted, marginBottom: 8 },
              ]}
            >
              LOG ENTRY
            </Text>
            {renderComposer(true)}
          </ScrollView>
        </View>

        <View
          style={[
            styles.foldSeam,
            { width: layout.hingeGutter, backgroundColor: theme.foldDivider },
          ]}
        />

        {/* Right Pane — Breakdown, Saving Tips, and Ledger */}
        <View style={[styles.rightPane, { backgroundColor: theme.bg }]}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.paneScrollPad}
            keyboardShouldPersistTaps="handled"
          >
            {renderBreakdownCard()}
            {renderSavingTipsCard()}
            {renderLedgerCard()}
          </ScrollView>
        </View>

        {renderEditModal()}
      </View>
    );
  }

  // --- OUTER DISPLAY (466 x 678) OR DUO SPLIT COMPACT PANE ---
  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.compactScrollPad,
          embeddedCompact && { paddingHorizontal: 14, paddingTop: 14 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.compactHeader}>
          <Text
            role="heading"
            style={[
              embeddedCompact ? styles.splitPaneHeading : styles.pageTitle,
              { color: theme.ink },
            ]}
          >
            Money
          </Text>
          {renderMonthBar()}
        </View>

        {renderSummaryCard()}

        <View style={{ height: 12 }} />
        {renderComposer(false)}

        {/* Sub-view switcher for fast one-handed browsing */}
        <View
          style={[
            styles.compactSwitcher,
            { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
          ]}
        >
          <Pressable
            onPress={() => setCompactTab('overview')}
            style={[
              styles.compactSwitchBtn,
              {
                backgroundColor:
                  compactTab === 'overview' ? theme.surface : 'transparent',
              },
            ]}
          >
            <Text
              style={[
                styles.compactSwitchText,
                {
                  color:
                    compactTab === 'overview' ? theme.ink : theme.inkSecondary,
                  fontWeight: compactTab === 'overview' ? '600' : '500',
                },
              ]}
            >
              Breakdown &amp; Tips
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setCompactTab('ledger')}
            style={[
              styles.compactSwitchBtn,
              {
                backgroundColor:
                  compactTab === 'ledger' ? theme.surface : 'transparent',
              },
            ]}
          >
            <Text
              style={[
                styles.compactSwitchText,
                {
                  color:
                    compactTab === 'ledger' ? theme.ink : theme.inkSecondary,
                  fontWeight: compactTab === 'ledger' ? '600' : '500',
                },
              ]}
            >
              History ({monthTransactions.length})
            </Text>
          </Pressable>
        </View>

        {compactTab === 'overview' ? (
          <>
            {renderBreakdownCard()}
            {renderSavingTipsCard()}
          </>
        ) : (
          renderLedgerCard()
        )}
      </ScrollView>

      {renderEditModal()}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  dualRoot: {
    flex: 1,
    flexDirection: 'row',
    position: 'relative',
  },
  leftPane: {
    flexGrow: 0,
    flexShrink: 0,
    height: '100%',
    overflow: 'hidden',
  },
  rightPane: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    overflow: 'hidden',
  },
  horizontalScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  foldSeam: {
    height: '100%',
    flexShrink: 0,
  },
  paneScrollPad: {
    padding: 18,
    paddingBottom: 32,
  },
  compactScrollPad: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
  },
  paneHeader: {
    marginBottom: 12,
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
    flexWrap: 'wrap',
  },
  pageTitle: {
    fontFamily: FONT_SANS,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.45,
  },
  splitPaneHeading: {
    fontFamily: FONT_SANS,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  subtitle: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    marginTop: 2,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  monthStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.sm,
    height: 34,
  },
  monthArrowBtn: {
    width: 30,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  monthLabel: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 6,
    fontVariantNumeric: 'tabular-nums',
  },
  currencyChip: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  currencyChipText: {
    fontFamily: FONT_MONO,
    fontSize: 12,
    fontWeight: '600',
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 14,
    gap: 12,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryKicker: {
    fontFamily: FONT_SANS,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  netAmount: {
    fontFamily: FONT_MONO,
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.6,
    marginTop: 2,
  },
  savingsPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  savingsPillText: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    fontWeight: '600',
  },
  cashflowTrack: {
    width: '100%',
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  cashflowFill: {
    height: '100%',
    borderRadius: 999,
  },
  inOutGrid: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inOutCell: {
    flex: 1,
    gap: 2,
  },
  inOutDivider: {
    width: 1,
    height: 28,
    marginHorizontal: 12,
  },
  inOutLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inOutLabel: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '500',
  },
  inOutValue: {
    fontFamily: FONT_MONO,
    fontSize: 15,
    fontWeight: '600',
  },
  composerCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  typeToggleRow: {
    flexDirection: 'row',
    padding: 5,
    gap: 5,
    borderBottomWidth: 1,
  },
  typeToggleBtn: {
    flex: 1,
    height: 30,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  typeToggleText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  composerInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 7,
    gap: 6,
  },
  amountFieldWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.xs,
    paddingHorizontal: 8,
    width: 96,
    height: 38,
    gap: 3,
  },
  amountPrefix: {
    fontFamily: FONT_MONO,
    fontSize: 14,
    fontWeight: '600',
  },
  amountInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_MONO,
    fontSize: 16,
    fontWeight: '600',
    outlineStyle: 'none',
  },
  titleInput: {
    flex: 1,
    minWidth: 0,
    height: 38,
    paddingHorizontal: 6,
    fontFamily: FONT_SANS,
    fontSize: 16,
    outlineStyle: 'none',
  },
  composerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  composerSubmitBtn: {
    width: 36,
    height: 36,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  composerDetails: {
    borderTopWidth: 1,
    padding: 10,
    gap: 9,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    paddingVertical: 1,
  },
  dateRecurRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  miniPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  miniPillText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
  },
  noteInput: {
    height: 38,
    borderRadius: RADII.xs,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontFamily: FONT_SANS,
    fontSize: 16,
    outlineStyle: 'none',
  },
  compactSwitcher: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: RADII.sm,
    padding: 3,
    marginTop: 12,
    marginBottom: 14,
  },
  compactSwitchBtn: {
    flex: 1,
    height: 32,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  compactSwitchText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
  },
  sectionBlock: {
    marginBottom: 18,
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    gap: 8,
  },
  kickerIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sectionKicker: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  clearFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    cursor: 'pointer',
  },
  clearFilterText: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  emptyInner: {
    padding: 20,
    alignItems: 'center',
  },
  emptySub: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    textAlign: 'center',
  },
  breakdownRow: {
    paddingHorizontal: 13,
    paddingVertical: 11,
    gap: 7,
    cursor: 'pointer',
  },
  breakdownTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  breakdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  breakdownCategory: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '600',
  },
  breakdownCount: {
    fontFamily: FONT_MONO,
    fontSize: 11,
  },
  breakdownRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  breakdownAmount: {
    fontFamily: FONT_MONO,
    fontSize: 13.5,
    fontWeight: '600',
  },
  breakdownPct: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    width: 34,
    textAlign: 'right',
  },
  barTrack: {
    width: '100%',
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  tipRow: {
    flexDirection: 'row',
    padding: 13,
    gap: 11,
  },
  tipAccentBar: {
    width: 3,
    borderRadius: 2,
    flexShrink: 0,
  },
  tipBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  tipTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  tipTitle: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '600',
  },
  tipSaveBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  tipSaveText: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
    fontWeight: '600',
  },
  tipDetail: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    lineHeight: 18.5,
  },
  ledgerFilterRow: {
    flexDirection: 'row',
    gap: 5,
  },
  ledgerFilterPill: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    cursor: 'pointer',
  },
  ledgerFilterText: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
  },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 8,
  },
  txnLeft: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  txnTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  txnTitle: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '500',
    flexShrink: 1,
  },
  txnMetaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  txnDate: {
    fontFamily: FONT_MONO,
    fontSize: 11,
  },
  catBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  catBadgeText: {
    fontFamily: FONT_SANS,
    fontSize: 10.5,
    fontWeight: '600',
  },
  txnNote: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    flexShrink: 1,
  },
  txnRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0,
  },
  txnAmount: {
    fontFamily: FONT_MONO,
    fontSize: 13.5,
    fontWeight: '600',
    marginRight: 2,
  },
  rowIconBtn: {
    padding: 5,
    cursor: 'pointer',
  },
  modalBackdrop: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 55,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(14, 16, 15, 0.5)',
  },
  modalSheet: {
    width: '100%',
    maxWidth: 440,
    borderRadius: RADII.lg,
    borderWidth: 1,
    overflow: 'hidden',
    zIndex: 56,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  modalTitle: {
    fontFamily: FONT_SANS,
    fontSize: 16,
    fontWeight: '700',
  },
  modalBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  fieldLabel: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 4,
  },
  modalInput: {
    height: 40,
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: FONT_SANS,
    fontSize: 16,
    outlineStyle: 'none',
  },
  modalRowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  modalActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  savePrimaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADII.sm,
    cursor: 'pointer',
  },
  savePrimaryText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '600',
  },
});
