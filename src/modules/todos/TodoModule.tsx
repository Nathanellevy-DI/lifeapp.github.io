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
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Flag,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { DuoLayoutState } from '../../hooks/useDuoLayout';
import type { AppStore } from '../../store/useAppStore';
import { FONT_MONO, FONT_SANS, RADII } from '../../theme/tokens';
import {
  TODO_CATEGORIES,
  type TodoCategory,
  type TodoItem,
  type TodoPriority,
} from '../../types/models';

type TodoViewFilter = 'all' | 'today' | 'upcoming' | 'high';

interface TodoModuleProps {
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

function formatDueBadge(
  dueDate: string,
  today: string,
): { label: string; isUrgent: boolean } | null {
  if (!dueDate) return null;
  const tomorrow = offsetDateIso(1);
  if (dueDate < today) return { label: `Overdue · ${dueDate.slice(5)}`, isUrgent: true };
  if (dueDate === today) return { label: 'Today', isUrgent: true };
  if (dueDate === tomorrow) return { label: 'Tomorrow', isUrgent: false };
  return { label: dueDate.slice(5), isUrgent: false };
}

const PRIORITY_WEIGHT: Record<TodoPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

export const TodoModule: React.FC<TodoModuleProps> = ({
  store,
  layout,
  embeddedCompact = false,
}) => {
  const { theme } = useTheme();
  const [viewFilter, setViewFilter] = useState<TodoViewFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState<TodoCategory | 'All'>('All');
  const [showCompleted, setShowCompleted] = useState<boolean>(
    store.settings.showCheckedItems,
  );

  // Quick-add composer state
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<TodoCategory>('Personal');
  const [priority, setPriority] = useState<TodoPriority>('normal');
  const [dueDate, setDueDate] = useState('');
  const [composerExpanded, setComposerExpanded] = useState(false);

  // Edit modal state
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);

  const todayIso = getTodayIso();

  const totalActiveCount = useMemo(
    () => store.todos.filter((t) => !t.completed).length,
    [store.todos],
  );
  const totalCompletedCount = store.todos.length - totalActiveCount;
  const todayDueCount = useMemo(
    () =>
      store.todos.filter(
        (t) => !t.completed && !!t.dueDate && t.dueDate <= todayIso,
      ).length,
    [store.todos, todayIso],
  );
  const progressRatio =
    store.todos.length > 0 ? totalCompletedCount / store.todos.length : 0;

  const filteredActive = useMemo(() => {
    return store.todos
      .filter((t) => {
        if (t.completed) return false;
        if (selectedCategory !== 'All' && t.category !== selectedCategory) {
          return false;
        }
        if (viewFilter === 'today') {
          return !!t.dueDate && t.dueDate <= todayIso;
        }
        if (viewFilter === 'upcoming') {
          return !!t.dueDate && t.dueDate > todayIso;
        }
        if (viewFilter === 'high') {
          return t.priority === 'high';
        }
        return true;
      })
      .sort((a, b) => {
        // Overdue/Today first, then priority, then dueDate, then newest
        const aDueNow = !!a.dueDate && a.dueDate <= todayIso;
        const bDueNow = !!b.dueDate && b.dueDate <= todayIso;
        if (aDueNow !== bDueNow) return aDueNow ? -1 : 1;
        if (a.priority !== b.priority) {
          return PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
        }
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [store.todos, selectedCategory, viewFilter, todayIso]);

  const filteredCompleted = useMemo(() => {
    return store.todos.filter((t) => {
      if (!t.completed) return false;
      if (selectedCategory !== 'All' && t.category !== selectedCategory) {
        return false;
      }
      return true;
    });
  }, [store.todos, selectedCategory]);

  const groupedActive = useMemo(() => {
    const dueNow: TodoItem[] = [];
    const scheduled: TodoItem[] = [];
    const anytime: TodoItem[] = [];

    for (const item of filteredActive) {
      if (item.dueDate && item.dueDate <= todayIso) {
        dueNow.push(item);
      } else if (item.dueDate) {
        scheduled.push(item);
      } else {
        anytime.push(item);
      }
    }

    const groups: Array<{ label: string; items: TodoItem[] }> = [];
    if (dueNow.length > 0) groups.push({ label: 'Today & Overdue', items: dueNow });
    if (scheduled.length > 0) groups.push({ label: 'Upcoming', items: scheduled });
    if (anytime.length > 0) groups.push({ label: 'Anytime', items: anytime });
    return groups;
  }, [filteredActive, todayIso]);

  const presentCategories = useMemo(() => {
    const set = new Set<TodoCategory>();
    store.todos.forEach((t) => set.add(t.category));
    return TODO_CATEGORIES.filter((c) => set.has(c));
  }, [store.todos]);

  const handleQuickAdd = () => {
    if (!title.trim()) return;
    store.addTodo({
      title,
      note,
      category,
      priority,
      dueDate:
        !dueDate && viewFilter === 'today' ? todayIso : dueDate,
    });
    setTitle('');
    setNote('');
    setPriority('normal');
    setDueDate('');
  };

  const useSplitView = layout.isDualPane && !embeddedCompact;

  const viewTabs: Array<{ id: TodoViewFilter; label: string; count?: number }> = [
    { id: 'all', label: 'All', count: totalActiveCount },
    { id: 'today', label: 'Today', count: todayDueCount },
    { id: 'upcoming', label: 'Upcoming' },
    { id: 'high', label: 'High' },
  ];

  // --- Shared sub-renderers ---
  const renderViewTabs = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.horizontalScroll}
      contentContainerStyle={styles.viewTabsRow}
    >
      {viewTabs.map((tab) => {
        const active = viewFilter === tab.id;
        const highlightToday = tab.id === 'today' && todayDueCount > 0 && !active;
        return (
          <Pressable
            key={tab.id}
            nativeID={`todo-view-${tab.id}`}
            onPress={() => setViewFilter(tab.id)}
            style={({ pressed }) => [
              styles.viewTab,
              {
                backgroundColor: active
                  ? theme.accent
                  : highlightToday
                    ? theme.amberSoft
                    : theme.surfaceSubtle,
                borderColor: active
                  ? theme.accent
                  : highlightToday
                    ? theme.amber
                    : theme.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.viewTabText,
                {
                  color: active
                    ? theme.accentInk
                    : highlightToday
                      ? theme.amberText
                      : theme.ink,
                },
              ]}
            >
              {tab.label}
            </Text>
            {tab.count !== undefined && tab.count > 0 && (
              <Text
                style={[
                  styles.viewTabCount,
                  {
                    color: active
                      ? 'rgba(255,255,255,0.82)'
                      : highlightToday
                        ? theme.amberText
                        : theme.inkMuted,
                  },
                ]}
              >
                {tab.count}
              </Text>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );

  const renderCategoryFilters = () => {
    if (presentCategories.length <= 1) return null;
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.horizontalScroll}
        contentContainerStyle={styles.filterRow}
      >
        <Pressable
          onPress={() => setSelectedCategory('All')}
          style={[
            styles.filterPill,
            {
              backgroundColor:
                selectedCategory === 'All' ? theme.ink : theme.surface,
              borderColor:
                selectedCategory === 'All' ? theme.ink : theme.border,
            },
          ]}
        >
          <Text
            style={[
              styles.filterPillText,
              {
                color:
                  selectedCategory === 'All' ? theme.bg : theme.inkSecondary,
              },
            ]}
          >
            All categories
          </Text>
        </Pressable>
        {presentCategories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => setSelectedCategory(active ? 'All' : cat)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: active ? theme.ink : theme.surface,
                  borderColor: active ? theme.ink : theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: active ? theme.bg : theme.inkSecondary },
                ]}
              >
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    );
  };

  const renderComposer = (alwaysExpanded: boolean) => {
    const showDetails = alwaysExpanded || composerExpanded;
    const tomorrowIso = offsetDateIso(1);
    const weekIso = offsetDateIso(7);

    return (
      <View
        style={[
          styles.composerCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.composerTopRow}>
          <TextInput
            nativeID="todo-quick-add-input"
            value={title}
            onChangeText={setTitle}
            onSubmitEditing={handleQuickAdd}
            placeholder="Add a task..."
            placeholderTextColor={theme.inkMuted}
            returnKeyType="done"
            dir="auto"
            style={[styles.composerInput, { color: theme.ink }]}
          />
          {!alwaysExpanded && (
            <Pressable
              nativeID="todo-composer-options-btn"
              accessibilityRole="button"
              accessibilityLabel="Task details"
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
                size={16}
                color={composerExpanded ? theme.accentText : theme.inkSecondary}
                strokeWidth={1.85}
              />
            </Pressable>
          )}
          <Pressable
            nativeID="todo-add-submit-btn"
            accessibilityRole="button"
            accessibilityLabel="Add task"
            onPress={handleQuickAdd}
            style={({ pressed }) => [
              styles.composerSubmitBtn,
              {
                backgroundColor: title.trim()
                  ? theme.accent
                  : theme.surfaceSubtle,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Plus
              size={18}
              color={title.trim() ? theme.accentInk : theme.inkMuted}
              strokeWidth={2.2}
            />
          </Pressable>
        </View>

        {showDetails && (
          <View
            style={[styles.composerDetails, { borderTopColor: theme.border }]}
          >
            {/* Due date quick chips */}
            <View style={styles.inlineOptionRow}>
              <View style={styles.optionIconLabel}>
                <Calendar size={13} color={theme.inkMuted} strokeWidth={1.9} />
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.horizontalScrollFlex}
                contentContainerStyle={styles.chipRow}
              >
                {[
                  { label: 'No date', value: '' },
                  { label: 'Today', value: todayIso },
                  { label: 'Tomorrow', value: tomorrowIso },
                  { label: '+7d', value: weekIso },
                ].map((opt) => {
                  const active = dueDate === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => setDueDate(opt.value)}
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
                            color: active
                              ? theme.accentText
                              : theme.inkSecondary,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* Priority */}
            <View style={styles.inlineOptionRow}>
              <View style={styles.optionIconLabel}>
                <Flag size={13} color={theme.inkMuted} strokeWidth={1.9} />
              </View>
              <View style={styles.chipRow}>
                {(['normal', 'high', 'low'] as const).map((p) => {
                  const active = priority === p;
                  const isHigh = p === 'high';
                  return (
                    <Pressable
                      key={p}
                      onPress={() => setPriority(p)}
                      style={[
                        styles.miniPill,
                        {
                          backgroundColor: active
                            ? isHigh
                              ? theme.amberSoft
                              : theme.accentSoft
                            : theme.surfaceSubtle,
                          borderColor: active
                            ? isHigh
                              ? theme.amber
                              : theme.accent
                            : 'transparent',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniPillText,
                          {
                            color: active
                              ? isHigh
                                ? theme.amberText
                                : theme.accentText
                              : theme.inkSecondary,
                          },
                        ]}
                      >
                        {p === 'high' ? 'High' : p === 'low' ? 'Low' : 'Normal'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Category */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.horizontalScroll}
              contentContainerStyle={styles.chipRow}
            >
              {TODO_CATEGORIES.map((cat) => {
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

            {/* Note */}
            <TextInput
              value={note}
              onChangeText={setNote}
              onSubmitEditing={handleQuickAdd}
              placeholder="Optional note or details..."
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

  const renderTaskRow = (item: TodoItem, isLast: boolean) => {
    const compact = store.settings.compactDensity || embeddedCompact;
    const dueInfo = formatDueBadge(item.dueDate, todayIso);

    return (
      <View
        key={item.id}
        style={[
          styles.taskRow,
          {
            paddingVertical: compact ? 9 : 12,
            borderBottomColor: isLast ? 'transparent' : theme.border,
            borderBottomWidth: isLast ? 0 : 1,
          },
        ]}
      >
        <Pressable
          nativeID={`todo-check-${item.id}`}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.completed }}
          accessibilityLabel={`Toggle ${item.title}`}
          onPress={() => store.toggleTodo(item.id)}
          style={styles.taskMainPress}
        >
          <View
            style={[
              styles.checkbox,
              {
                backgroundColor: item.completed ? theme.accent : 'transparent',
                borderColor: item.completed
                  ? theme.accent
                  : item.priority === 'high' || dueInfo?.isUrgent
                    ? theme.amber
                    : theme.borderStrong,
              },
            ]}
          >
            {item.completed && (
              <Check size={13} color={theme.accentInk} strokeWidth={2.8} />
            )}
          </View>

          <View style={styles.taskTextBlock}>
            <View style={styles.taskTitleLine}>
              <Text
                dir="auto"
                style={[
                  styles.taskTitle,
                  {
                    color: item.completed ? theme.inkMuted : theme.ink,
                    textDecorationLine: item.completed ? 'line-through' : 'none',
                  },
                ]}
              >
                {item.title}
              </Text>
              {item.priority === 'high' && !item.completed && (
                <View
                  style={[
                    styles.priorityTag,
                    { backgroundColor: theme.amberSoft },
                  ]}
                >
                  <Text
                    style={[styles.priorityTagText, { color: theme.amberText }]}
                  >
                    High
                  </Text>
                </View>
              )}
            </View>

            {!!item.note && (
              <Text
                dir="auto"
                numberOfLines={1}
                style={[styles.taskNote, { color: theme.inkMuted }]}
              >
                {item.note}
              </Text>
            )}

            <View style={styles.taskMetaRow}>
              <View
                style={[
                  styles.categoryBadge,
                  { backgroundColor: theme.badgeNeutralBg },
                ]}
              >
                <Text
                  style={[
                    styles.categoryBadgeText,
                    { color: theme.badgeNeutralText },
                  ]}
                >
                  {item.category}
                </Text>
              </View>
              {dueInfo && !item.completed && (
                <View
                  style={[
                    styles.dueBadge,
                    {
                      backgroundColor: dueInfo.isUrgent
                        ? theme.amberSoft
                        : theme.surfaceSubtle,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.dueBadgeText,
                      {
                        color: dueInfo.isUrgent
                          ? theme.amberText
                          : theme.inkSecondary,
                      },
                    ]}
                  >
                    {dueInfo.label}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </Pressable>

        <View style={styles.taskRightActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Edit ${item.title}`}
            onPress={() => setEditingTodo(item)}
            style={({ pressed }) => [
              styles.rowIconBtn,
              { opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Pencil size={14} color={theme.inkMuted} strokeWidth={1.85} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete ${item.title}`}
            onPress={() => store.deleteTodo(item.id)}
            style={({ pressed }) => [
              styles.rowIconBtn,
              { opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Trash2 size={14} color={theme.inkMuted} strokeWidth={1.85} />
          </Pressable>
        </View>
      </View>
    );
  };

  const renderTaskListContent = () => (
    <View style={styles.listContent}>
      {groupedActive.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.emptyTitle, { color: theme.ink }]}>
            {totalActiveCount === 0 ? 'All clear' : 'No tasks in this view'}
          </Text>
          <Text style={[styles.emptySub, { color: theme.inkSecondary }]}>
            {totalActiveCount === 0
              ? 'Add a task above to plan your day.'
              : 'Try switching filters or add a new task.'}
          </Text>
        </View>
      ) : (
        groupedActive.map((group) => (
          <View key={group.label} style={styles.groupSection}>
            <View style={styles.groupHeaderRow}>
              <Text style={[styles.groupTitle, { color: theme.inkMuted }]}>
                {group.label}
              </Text>
              <Text style={[styles.groupCount, { color: theme.inkMuted }]}>
                {group.items.length}
              </Text>
            </View>
            <View
              style={[
                styles.groupCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {group.items.map((item, idx) =>
                renderTaskRow(item, idx === group.items.length - 1),
              )}
            </View>
          </View>
        ))
      )}

      {filteredCompleted.length > 0 && (
        <View style={styles.completedSection}>
          <View style={styles.completedHeaderRow}>
            <Pressable
              onPress={() => setShowCompleted((p) => !p)}
              style={styles.completedToggleBtn}
            >
              {showCompleted ? (
                <ChevronDown size={15} color={theme.inkSecondary} strokeWidth={2} />
              ) : (
                <ChevronRight size={15} color={theme.inkSecondary} strokeWidth={2} />
              )}
              <Text
                style={[styles.completedHeading, { color: theme.inkSecondary }]}
              >
                Completed ({filteredCompleted.length})
              </Text>
            </Pressable>

            <Pressable
              onPress={() => store.clearCompletedTodos()}
              style={({ pressed }) => [
                styles.subtleActionBtn,
                { opacity: pressed ? 0.65 : 1 },
              ]}
            >
              <Trash2 size={13} color={theme.danger} strokeWidth={1.85} />
              <Text style={[styles.subtleActionText, { color: theme.danger }]}>
                Clear
              </Text>
            </Pressable>
          </View>

          {showCompleted && (
            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            >
              {filteredCompleted.map((item, idx) =>
                renderTaskRow(item, idx === filteredCompleted.length - 1),
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );

  const renderEditSheet = () => {
    if (!editingTodo) return null;
    return (
      <View style={styles.modalBackdrop}>
        <Pressable
          style={styles.modalScrim}
          onPress={() => setEditingTodo(null)}
        />
        <View
          style={[
            styles.modalSheet,
            { backgroundColor: theme.surface, borderColor: theme.borderStrong },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: theme.ink }]}>
              Edit Task
            </Text>
            <Pressable
              onPress={() => setEditingTodo(null)}
              style={styles.inlineIconBtn}
            >
              <X size={18} color={theme.inkSecondary} strokeWidth={2} />
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
              Task Title
            </Text>
            <TextInput
              value={editingTodo.title}
              onChangeText={(val) =>
                setEditingTodo({ ...editingTodo, title: val })
              }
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

            <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
              Due Date (YYYY-MM-DD)
            </Text>
            <View style={styles.dueEditRow}>
              <TextInput
                value={editingTodo.dueDate}
                onChangeText={(val) =>
                  setEditingTodo({ ...editingTodo, dueDate: val })
                }
                placeholder="No date"
                placeholderTextColor={theme.inkMuted}
                style={[
                  styles.modalInput,
                  {
                    flex: 1,
                    color: theme.ink,
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                    fontFamily: FONT_MONO,
                  },
                ]}
              />
              <Pressable
                onPress={() =>
                  setEditingTodo({ ...editingTodo, dueDate: todayIso })
                }
                style={[
                  styles.quickDateBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text
                  style={[styles.quickDateText, { color: theme.inkSecondary }]}
                >
                  Today
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  setEditingTodo({ ...editingTodo, dueDate: offsetDateIso(1) })
                }
                style={[
                  styles.quickDateBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text
                  style={[styles.quickDateText, { color: theme.inkSecondary }]}
                >
                  +1d
                </Text>
              </Pressable>
              {!!editingTodo.dueDate && (
                <Pressable
                  onPress={() =>
                    setEditingTodo({ ...editingTodo, dueDate: '' })
                  }
                  style={[
                    styles.quickDateBtn,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <X size={13} color={theme.inkMuted} strokeWidth={2} />
                </Pressable>
              )}
            </View>

            <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
              Priority
            </Text>
            <View style={styles.chipRow}>
              {(['normal', 'high', 'low'] as const).map((p) => {
                const active = editingTodo.priority === p;
                const isHigh = p === 'high';
                return (
                  <Pressable
                    key={p}
                    onPress={() =>
                      setEditingTodo({ ...editingTodo, priority: p })
                    }
                    style={[
                      styles.miniPill,
                      {
                        backgroundColor: active
                          ? isHigh
                            ? theme.amberSoft
                            : theme.accentSoft
                          : theme.surfaceSubtle,
                        borderColor: active
                          ? isHigh
                            ? theme.amber
                            : theme.accent
                          : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniPillText,
                        {
                          color: active
                            ? isHigh
                              ? theme.amberText
                              : theme.accentText
                            : theme.inkSecondary,
                        },
                      ]}
                    >
                      {p === 'high' ? 'High' : p === 'low' ? 'Low' : 'Normal'}
                    </Text>
                  </Pressable>
                );
              })}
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
              {TODO_CATEGORIES.map((cat) => {
                const active = editingTodo.category === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() =>
                      setEditingTodo({ ...editingTodo, category: cat })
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
                        {
                          color: active ? theme.accentText : theme.inkSecondary,
                        },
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
              value={editingTodo.note}
              onChangeText={(val) =>
                setEditingTodo({ ...editingTodo, note: val })
              }
              dir="auto"
              placeholder="Details, reminders..."
              placeholderTextColor={theme.inkMuted}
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
                onPress={() => setEditingTodo(null)}
                style={[
                  styles.cancelBtn,
                  { backgroundColor: theme.surfaceSubtle },
                ]}
              >
                <Text
                  style={[styles.cancelBtnText, { color: theme.inkSecondary }]}
                >
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (editingTodo.title.trim()) {
                    store.updateTodo(editingTodo.id, {
                      title: editingTodo.title.trim(),
                      note: editingTodo.note.trim(),
                      category: editingTodo.category,
                      priority: editingTodo.priority,
                      dueDate: editingTodo.dueDate.trim(),
                    });
                  }
                  setEditingTodo(null);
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

  // --- TABLETOP POSE (Upper = Task list, Lower flat = Quick-add & filters) ---
  if (layout.isTabletop && !embeddedCompact) {
    return (
      <View style={[styles.root, { backgroundColor: theme.bg }]}>
        <ScrollView
          style={{ height: layout.topSegmentHeight, flexGrow: 0 }}
          contentContainerStyle={styles.paneScrollPad}
        >
          <View style={styles.compactHeader}>
            <Text role="heading" style={[styles.pageTitle, { color: theme.ink }]}>
              To-Do
            </Text>
            <Text style={[styles.progressMeta, { color: theme.inkSecondary }]}>
              {totalActiveCount} active
            </Text>
          </View>
          {renderTaskListContent()}
        </ScrollView>

        <View
          style={[
            styles.tabletopHinge,
            { backgroundColor: theme.foldDivider },
          ]}
        />

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.paneScrollPad}
          keyboardShouldPersistTaps="handled"
        >
          {renderViewTabs()}
          <View style={{ height: 10 }} />
          {renderComposer(true)}
          <View style={{ height: 10 }} />
          {renderCategoryFilters()}
        </ScrollView>
        {renderEditSheet()}
      </View>
    );
  }

  // --- UNFOLDED DUAL-PANE VIEW (iPhone Duo 7.6" Inner Display) ---
  if (useSplitView) {
    const viewHeading =
      viewFilter === 'today'
        ? 'Today & Overdue'
        : viewFilter === 'upcoming'
          ? 'Upcoming Tasks'
          : viewFilter === 'high'
            ? 'High Priority'
            : 'All Tasks';

    return (
      <View style={[styles.dualRoot, { backgroundColor: theme.bg }]}>
        {/* Left Pane — Ends cleanly before the 445px center fold */}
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
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text
                  role="heading"
                  style={[styles.pageTitle, { color: theme.ink }]}
                >
                  To-Do
                </Text>
                <Text style={[styles.subtitle, { color: theme.inkSecondary }]}>
                  {totalActiveCount} active · {totalCompletedCount} completed
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.progressTrack,
                { backgroundColor: theme.surfaceSubtle },
              ]}
            >
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.round(progressRatio * 100)}%`,
                    backgroundColor: theme.accent,
                  },
                ]}
              />
            </View>

            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
                VIEWS
              </Text>
              {renderViewTabs()}
            </View>

            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
                NEW TASK
              </Text>
              {renderComposer(true)}
            </View>

            {presentCategories.length > 1 && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
                  CATEGORY
                </Text>
                {renderCategoryFilters()}
              </View>
            )}
          </ScrollView>
        </View>

        <View
          style={[
            styles.foldSeam,
            { width: layout.hingeGutter, backgroundColor: theme.foldDivider },
          ]}
        />

        {/* Right Pane — Active Tasks */}
        <View style={[styles.rightPane, { backgroundColor: theme.bg }]}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.paneScrollPad}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.rightPaneTopRow}>
              <Text style={[styles.rightPaneTitle, { color: theme.ink }]}>
                {viewHeading}
              </Text>
              {selectedCategory !== 'All' && (
                <Pressable
                  onPress={() => setSelectedCategory('All')}
                  style={[
                    styles.activeFilterChip,
                    { backgroundColor: theme.accentSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.activeFilterChipText,
                      { color: theme.accentText },
                    ]}
                  >
                    {selectedCategory}
                  </Text>
                  <X size={12} color={theme.accentText} strokeWidth={2.2} />
                </Pressable>
              )}
            </View>
            {renderTaskListContent()}
          </ScrollView>
        </View>
        {renderEditSheet()}
      </View>
    );
  }

  // --- OUTER DISPLAY (5.4" Folded) OR DUO SPLIT COMPACT PANE ---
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
          <View>
            <Text
              role="heading"
              style={[
                embeddedCompact ? styles.splitPaneHeading : styles.pageTitle,
                { color: theme.ink },
              ]}
            >
              To-Do
            </Text>
            <Text style={[styles.subtitle, { color: theme.inkSecondary }]}>
              {totalActiveCount} active
              {todayDueCount > 0 ? ` · ${todayDueCount} due today` : ''}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.progressTrack,
            { backgroundColor: theme.surfaceSubtle, marginBottom: 12 },
          ]}
        >
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.round(progressRatio * 100)}%`,
                backgroundColor: theme.accent,
              },
            ]}
          />
        </View>

        {renderViewTabs()}

        <View style={{ height: 10 }} />
        {renderComposer(false)}

        {presentCategories.length > 1 && (
          <View style={{ marginTop: 10 }}>{renderCategoryFilters()}</View>
        )}

        <View style={{ height: 14 }} />
        {renderTaskListContent()}
      </ScrollView>
      {renderEditSheet()}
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
  horizontalScrollFlex: {
    flex: 1,
    minWidth: 0,
  },
  foldSeam: {
    height: '100%',
    flexShrink: 0,
  },
  tabletopHinge: {
    height: 10,
    width: '100%',
  },
  paneScrollPad: {
    padding: 18,
    paddingBottom: 28,
  },
  compactScrollPad: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 28,
  },
  paneHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 10,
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
    fontVariantNumeric: 'tabular-nums',
  },
  progressMeta: {
    fontFamily: FONT_MONO,
    fontSize: 12,
  },
  progressTrack: {
    width: '100%',
    height: 3,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  sectionBlock: {
    marginBottom: 16,
    gap: 8,
  },
  sectionKicker: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  viewTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 2,
  },
  viewTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
    cursor: 'pointer',
  },
  viewTabText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
  },
  viewTabCount: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    fontWeight: '500',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    cursor: 'pointer',
  },
  filterPillText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
  },
  composerCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  composerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 6,
    paddingLeft: 12,
    gap: 6,
  },
  composerInput: {
    flex: 1,
    height: 38,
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
  inlineOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionIconLabel: {
    width: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    paddingVertical: 1,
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
  rightPaneTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  rightPaneTitle: {
    fontFamily: FONT_SANS,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  activeFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    cursor: 'pointer',
  },
  activeFilterChipText: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
  },
  listContent: {
    gap: 16,
  },
  groupSection: {
    gap: 6,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  groupTitle: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  groupCount: {
    fontFamily: FONT_MONO,
    fontSize: 11,
  },
  groupCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    gap: 8,
  },
  taskMainPress: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    cursor: 'pointer',
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 6,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  taskTextBlock: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  taskTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  taskTitle: {
    fontFamily: FONT_SANS,
    fontSize: 14.5,
    fontWeight: '500',
    lineHeight: 20,
  },
  priorityTag: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  priorityTagText: {
    fontFamily: FONT_SANS,
    fontSize: 10,
    fontWeight: '600',
  },
  taskNote: {
    fontFamily: FONT_SANS,
    fontSize: 12,
  },
  taskMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
    flexWrap: 'wrap',
  },
  categoryBadge: {
    paddingHorizontal: 6.5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  categoryBadgeText: {
    fontFamily: FONT_SANS,
    fontSize: 10.5,
    fontWeight: '600',
  },
  dueBadge: {
    paddingHorizontal: 6.5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dueBadgeText: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
    fontWeight: '500',
  },
  taskRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  rowIconBtn: {
    padding: 6,
    cursor: 'pointer',
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontFamily: FONT_SANS,
    fontSize: 15,
    fontWeight: '600',
  },
  emptySub: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  completedSection: {
    gap: 8,
    marginTop: 4,
  },
  completedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  completedToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    cursor: 'pointer',
  },
  completedHeading: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  subtleActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    cursor: 'pointer',
  },
  subtleActionText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  inlineIconBtn: {
    padding: 5,
    cursor: 'pointer',
  },
  modalBackdrop: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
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
    zIndex: 51,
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
  dueEditRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  quickDateBtn: {
    height: 40,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  quickDateText: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    fontWeight: '500',
  },
  modalActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 12,
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.sm,
    cursor: 'pointer',
  },
  cancelBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '600',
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
