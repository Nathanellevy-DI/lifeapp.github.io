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
  Check,
  ChevronDown,
  ChevronRight,
  Flag,
  FolderPlus,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { DuoLayoutState } from '../../hooks/useDuoLayout';
import type { AppStore } from '../../store/useAppStore';
import { FONT_MONO, FONT_SANS, RADII } from '../../theme/tokens';
import {
  SHOPPING_CATEGORIES,
  type ShoppingCategory,
  type ShoppingItem,
} from '../../types/models';

const QUICK_UNITS = ['pcs', 'kg', 'g', 'L', 'pack', 'loaf', 'pair'] as const;

interface ShoppingModuleProps {
  store: AppStore;
  layout: DuoLayoutState;
  /** True when rendered inside one half of Duo Split mode */
  embeddedCompact?: boolean;
}

function parseQuickInput(raw: string): { name: string; quantity?: string } {
  const trimmed = raw.trim();
  // Match trailing "x2" or "*3"
  const trailingMatch = trimmed.match(/^(.*?)\s+[x×*]\s*(\d+(?:\.\d+)?)$/i);
  if (trailingMatch && trailingMatch[1].trim()) {
    return { name: trailingMatch[1].trim(), quantity: trailingMatch[2] };
  }
  // Match leading "2x Milk"
  const leadingMatch = trimmed.match(/^(\d+(?:\.\d+)?)\s*[x×]\s+(.+)$/i);
  if (leadingMatch && leadingMatch[2].trim()) {
    return { name: leadingMatch[2].trim(), quantity: leadingMatch[1] };
  }
  return { name: trimmed };
}

export const ShoppingModule: React.FC<ShoppingModuleProps> = ({
  store,
  layout,
  embeddedCompact = false,
}) => {
  const { theme } = useTheme();
  const [activeListId, setActiveListId] = useState<string>(
    store.shoppingLists[0]?.id ?? 'list_groceries',
  );
  const [selectedCategory, setSelectedCategory] = useState<ShoppingCategory | 'All'>('All');
  const [showCheckedSection, setShowCheckedSection] = useState<boolean>(
    store.settings.showCheckedItems,
  );

  // Quick-Add composer state
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [category, setCategory] = useState<ShoppingCategory>('Produce');
  const [note, setNote] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [composerExpanded, setComposerExpanded] = useState(false);

  // New list inline state
  const [addingList, setAddingList] = useState(false);
  const [newListName, setNewListName] = useState('');

  // Editing item state
  const [editingItem, setEditingItem] = useState<ShoppingItem | null>(null);

  // Share feedback
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const validActiveListId = store.shoppingLists.some((l) => l.id === activeListId)
    ? activeListId
    : store.shoppingLists[0]?.id ?? '';

  const activeList = store.shoppingLists.find((l) => l.id === validActiveListId);

  const listItems = useMemo(
    () => store.shoppingItems.filter((i) => i.listId === validActiveListId),
    [store.shoppingItems, validActiveListId],
  );

  const pendingItems = useMemo(() => {
    const filtered = listItems.filter((i) => {
      if (i.checked) return false;
      if (selectedCategory !== 'All' && i.category !== selectedCategory) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority === 'urgent' ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [listItems, selectedCategory]);

  const checkedItems = useMemo(
    () =>
      listItems
        .filter((i) => i.checked)
        .filter((i) => (selectedCategory === 'All' ? true : i.category === selectedCategory)),
    [listItems, selectedCategory],
  );

  const totalPendingCount = useMemo(
    () => listItems.filter((i) => !i.checked).length,
    [listItems],
  );
  const totalCheckedCount = listItems.length - totalPendingCount;
  const progressRatio = listItems.length > 0 ? totalCheckedCount / listItems.length : 0;

  const groupedPending = useMemo(() => {
    const map = new Map<ShoppingCategory, ShoppingItem[]>();
    for (const item of pendingItems) {
      const existing = map.get(item.category);
      if (existing) {
        existing.push(item);
      } else {
        map.set(item.category, [item]);
      }
    }
    return SHOPPING_CATEGORIES.filter((cat) => map.has(cat)).map((cat) => ({
      category: cat,
      items: map.get(cat)!,
    }));
  }, [pendingItems]);

  const presentCategories = useMemo(() => {
    const set = new Set<ShoppingCategory>();
    listItems.forEach((item) => set.add(item.category));
    return SHOPPING_CATEGORIES.filter((c) => set.has(c));
  }, [listItems]);

  const handleQuickAdd = () => {
    if (!itemName.trim() || !validActiveListId) return;
    const parsed = parseQuickInput(itemName);
    const defaultCategory: ShoppingCategory =
      activeList?.name.toLowerCase().includes('base') ||
      activeList?.name.toLowerCase().includes('gear')
        ? 'Base & Gear'
        : category;

    store.addShoppingItem({
      listId: validActiveListId,
      name: parsed.name,
      quantity: parsed.quantity ?? quantity,
      unit,
      category: composerExpanded || layout.isDualPane ? category : defaultCategory,
      note,
      priority: urgent ? 'urgent' : 'normal',
    });

    setItemName('');
    setQuantity('1');
    setNote('');
    setUrgent(false);
  };

  const handleCreateList = () => {
    if (!newListName.trim()) {
      setAddingList(false);
      return;
    }
    const id = store.addShoppingList(newListName);
    setActiveListId(id);
    setSelectedCategory('All');
    setNewListName('');
    setAddingList(false);
  };

  const handleShareList = async () => {
    if (!activeList) return;
    const remaining = listItems.filter((i) => !i.checked);
    const lines = [
      `${activeList.name} (${remaining.length} items)`,
      ...remaining.map(
        (i) =>
          `[ ] ${i.name} — ${i.quantity} ${i.unit}${i.note ? ` (${i.note})` : ''}${
            i.priority === 'urgent' ? ' [Priority]' : ''
          }`,
      ),
    ];
    const text = lines.join('\n');

    try {
      if (navigator.share) {
        await navigator.share({ title: activeList.name, text });
        return;
      }
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        setShareFeedback('Copied');
        setTimeout(() => setShareFeedback(null), 1800);
      }
    } catch {
      // User cancelled native share sheet
    }
  };

  const stepQty = (delta: number) => {
    const num = parseFloat(quantity);
    if (Number.isNaN(num)) {
      setQuantity('1');
      return;
    }
    const next = Math.max(0.5, Math.round((num + delta) * 10) / 10);
    setQuantity(String(next));
  };

  const useSplitView = layout.isDualPane && !embeddedCompact;

  // --- Shared sub-renderers ---
  const renderListTabs = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.horizontalScroll}
      contentContainerStyle={styles.listTabsRow}
    >
      {store.shoppingLists.map((list) => {
        const active = list.id === validActiveListId;
        const count = store.shoppingItems.filter(
          (i) => i.listId === list.id && !i.checked,
        ).length;
        return (
          <Pressable
            key={list.id}
            nativeID={`shopping-list-tab-${list.id}`}
            onPress={() => {
              setActiveListId(list.id);
              setSelectedCategory('All');
              if (
                list.name.toLowerCase().includes('base') ||
                list.name.toLowerCase().includes('gear')
              ) {
                setCategory('Base & Gear');
              }
            }}
            style={({ pressed }) => [
              styles.listTab,
              {
                backgroundColor: active ? theme.accent : theme.surfaceSubtle,
                borderColor: active ? theme.accent : theme.border,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.listTabText,
                { color: active ? theme.accentInk : theme.ink },
              ]}
            >
              {list.name}
            </Text>
            <Text
              style={[
                styles.listTabCount,
                {
                  color: active ? 'rgba(255,255,255,0.82)' : theme.inkMuted,
                },
              ]}
            >
              {count}
            </Text>
          </Pressable>
        );
      })}

      {addingList ? (
        <View
          style={[
            styles.newListInputWrap,
            { backgroundColor: theme.surface, borderColor: theme.accent },
          ]}
        >
          <TextInput
            value={newListName}
            onChangeText={setNewListName}
            onSubmitEditing={handleCreateList}
            placeholder="List name..."
            placeholderTextColor={theme.inkMuted}
            autoFocus
            dir="auto"
            style={[styles.newListInput, { color: theme.ink }]}
          />
          <Pressable onPress={handleCreateList} style={styles.inlineIconBtn}>
            <Check size={15} color={theme.accentText} strokeWidth={2.2} />
          </Pressable>
          <Pressable
            onPress={() => {
              setAddingList(false);
              setNewListName('');
            }}
            style={styles.inlineIconBtn}
          >
            <X size={15} color={theme.inkMuted} strokeWidth={2} />
          </Pressable>
        </View>
      ) : (
        <Pressable
          nativeID="shopping-new-list-btn"
          onPress={() => setAddingList(true)}
          style={({ pressed }) => [
            styles.addListChip,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <FolderPlus size={14} color={theme.inkSecondary} strokeWidth={1.85} />
          <Text style={[styles.addListText, { color: theme.inkSecondary }]}>
            New list
          </Text>
        </Pressable>
      )}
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
            All aisles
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

  const renderQuickAddComposer = (alwaysExpanded: boolean) => {
    const showDetails = alwaysExpanded || composerExpanded;

    return (
      <View
        style={[
          styles.composerCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
        ]}
      >
        <View style={styles.composerTopRow}>
          <TextInput
            nativeID="shopping-quick-add-input"
            value={itemName}
            onChangeText={setItemName}
            onSubmitEditing={handleQuickAdd}
            placeholder="Add item (e.g. Milk x2)..."
            placeholderTextColor={theme.inkMuted}
            returnKeyType="done"
            dir="auto"
            style={[styles.composerInput, { color: theme.ink }]}
          />
          {!alwaysExpanded && (
            <Pressable
              nativeID="shopping-composer-options-btn"
              accessibilityLabel="Item details"
              onPress={() => setComposerExpanded((prev) => !prev)}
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
            nativeID="shopping-add-submit-btn"
            accessibilityLabel="Add shopping item"
            onPress={handleQuickAdd}
            style={({ pressed }) => [
              styles.composerSubmitBtn,
              {
                backgroundColor: itemName.trim()
                  ? theme.accent
                  : theme.surfaceSubtle,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Plus
              size={18}
              color={itemName.trim() ? theme.accentInk : theme.inkMuted}
              strokeWidth={2.2}
            />
          </Pressable>
        </View>

        {showDetails && (
          <View
            style={[
              styles.composerDetails,
              { borderTopColor: theme.border },
            ]}
          >
            {/* Quantity + Unit + Priority */}
            <View style={styles.qtyUnitRow}>
              <View
                style={[
                  styles.stepperGroup,
                  { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                ]}
              >
                <Pressable
                  accessibilityLabel="Decrease quantity"
                  onPress={() => stepQty(-1)}
                  style={styles.stepperBtn}
                >
                  <Minus size={14} color={theme.inkSecondary} strokeWidth={2} />
                </Pressable>
                <TextInput
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="decimal-pad"
                  style={[styles.qtyInput, { color: theme.ink }]}
                />
                <Pressable
                  accessibilityLabel="Increase quantity"
                  onPress={() => stepQty(1)}
                  style={styles.stepperBtn}
                >
                  <Plus size={14} color={theme.inkSecondary} strokeWidth={2} />
                </Pressable>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.horizontalScrollFlex}
                contentContainerStyle={styles.unitRow}
              >
                {QUICK_UNITS.map((u) => {
                  const active = unit === u;
                  return (
                    <Pressable
                      key={u}
                      onPress={() => setUnit(u)}
                      style={[
                        styles.unitPill,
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
                          styles.unitText,
                          {
                            color: active ? theme.accentText : theme.inkSecondary,
                          },
                        ]}
                      >
                        {u}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Pressable
                onPress={() => setUrgent((p) => !p)}
                accessibilityLabel="Mark urgent"
                style={[
                  styles.urgentToggle,
                  {
                    backgroundColor: urgent
                      ? theme.amberSoft
                      : theme.surfaceSubtle,
                    borderColor: urgent ? theme.amber : 'transparent',
                  },
                ]}
              >
                <Flag
                  size={13}
                  color={urgent ? theme.amberText : theme.inkMuted}
                  strokeWidth={2}
                />
                <Text
                  style={[
                    styles.urgentToggleText,
                    { color: urgent ? theme.amberText : theme.inkSecondary },
                  ]}
                >
                  Priority
                </Text>
              </Pressable>
            </View>

            {/* Aisle / Category selector */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.horizontalScroll}
              contentContainerStyle={styles.categorySelectRow}
            >
              {SHOPPING_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setCategory(cat)}
                    style={[
                      styles.catPill,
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
                        styles.catPillText,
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

            {/* Optional Note */}
            <TextInput
              value={note}
              onChangeText={setNote}
              onSubmitEditing={handleQuickAdd}
              placeholder="Optional note (brand, size, store)..."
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

  const renderItemRow = (item: ShoppingItem, isLast: boolean) => {
    const compact = store.settings.compactDensity || embeddedCompact;
    return (
      <View
        key={item.id}
        style={[
          styles.itemRow,
          {
            paddingVertical: compact ? 9 : 12,
            borderBottomColor: isLast ? 'transparent' : theme.border,
            borderBottomWidth: isLast ? 0 : 1,
          },
        ]}
      >
        <Pressable
          nativeID={`shopping-check-${item.id}`}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.checked }}
          accessibilityLabel={`Toggle ${item.name}`}
          onPress={() => store.toggleShoppingItem(item.id)}
          style={styles.itemMainPress}
        >
          <View
            style={[
              styles.checkbox,
              {
                backgroundColor: item.checked ? theme.accent : 'transparent',
                borderColor: item.checked
                  ? theme.accent
                  : item.priority === 'urgent'
                    ? theme.amber
                    : theme.borderStrong,
              },
            ]}
          >
            {item.checked && (
              <Check size={13} color={theme.accentInk} strokeWidth={2.8} />
            )}
          </View>

          <View style={styles.itemTextBlock}>
            <View style={styles.itemTitleLine}>
              <Text
                dir="auto"
                style={[
                  styles.itemName,
                  {
                    color: item.checked ? theme.inkMuted : theme.ink,
                    textDecorationLine: item.checked ? 'line-through' : 'none',
                  },
                ]}
              >
                {item.name}
              </Text>
              {item.priority === 'urgent' && !item.checked && (
                <View
                  style={[
                    styles.priorityTag,
                    { backgroundColor: theme.amberSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.priorityTagText,
                      { color: theme.amberText },
                    ]}
                  >
                    Priority
                  </Text>
                </View>
              )}
            </View>
            {!!item.note && (
              <Text
                dir="auto"
                numberOfLines={1}
                style={[styles.itemNote, { color: theme.inkMuted }]}
              >
                {item.note}
              </Text>
            )}
          </View>
        </Pressable>

        <View style={styles.itemRightActions}>
          <View
            style={[
              styles.qtyBadge,
              { backgroundColor: theme.surfaceSubtle },
            ]}
          >
            <Text style={[styles.qtyBadgeText, { color: theme.inkSecondary }]}>
              {item.quantity} {item.unit}
            </Text>
          </View>
          <Pressable
            accessibilityLabel={`Edit ${item.name}`}
            onPress={() => setEditingItem(item)}
            style={({ pressed }) => [
              styles.rowIconBtn,
              { opacity: pressed ? 0.6 : 1 },
            ]}
          >
            <Pencil size={14} color={theme.inkMuted} strokeWidth={1.85} />
          </Pressable>
          <Pressable
            accessibilityLabel={`Delete ${item.name}`}
            onPress={() => store.deleteShoppingItem(item.id)}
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

  const renderChecklistContent = () => (
    <View style={styles.checklistContent}>
      {groupedPending.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.emptyTitle, { color: theme.ink }]}>
            {listItems.length === 0 ? 'List is empty' : 'Everything picked up'}
          </Text>
          <Text style={[styles.emptySub, { color: theme.inkSecondary }]}>
            {listItems.length === 0
              ? 'Add an item above — type "Milk x2" for fast quantity entry.'
              : 'All items in this view are checked off.'}
          </Text>
        </View>
      ) : (
        groupedPending.map((group) => (
          <View key={group.category} style={styles.groupSection}>
            <View style={styles.groupHeaderRow}>
              <Text style={[styles.groupTitle, { color: theme.inkMuted }]}>
                {group.category}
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
                renderItemRow(item, idx === group.items.length - 1),
              )}
            </View>
          </View>
        ))
      )}

      {/* Checked / In Basket collapsible drawer */}
      {checkedItems.length > 0 && (
        <View style={styles.checkedSection}>
          <View style={styles.checkedHeaderRow}>
            <Pressable
              onPress={() => setShowCheckedSection((p) => !p)}
              style={styles.checkedToggleBtn}
            >
              {showCheckedSection ? (
                <ChevronDown size={15} color={theme.inkSecondary} strokeWidth={2} />
              ) : (
                <ChevronRight size={15} color={theme.inkSecondary} strokeWidth={2} />
              )}
              <Text style={[styles.checkedHeading, { color: theme.inkSecondary }]}>
                In basket ({checkedItems.length})
              </Text>
            </Pressable>

            <View style={styles.checkedBulkActions}>
              <Pressable
                onPress={() => store.uncheckAllItems(validActiveListId)}
                style={({ pressed }) => [
                  styles.subtleActionBtn,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <RotateCcw size={13} color={theme.inkSecondary} strokeWidth={1.85} />
                <Text
                  style={[styles.subtleActionText, { color: theme.inkSecondary }]}
                >
                  Reset
                </Text>
              </Pressable>
              <Pressable
                onPress={() => store.clearCheckedItems(validActiveListId)}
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
          </View>

          {showCheckedSection && (
            <View
              style={[
                styles.groupCard,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                },
              ]}
            >
              {checkedItems.map((item, idx) =>
                renderItemRow(item, idx === checkedItems.length - 1),
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );

  const renderEditSheet = () => {
    if (!editingItem) return null;
    return (
      <View style={styles.modalBackdrop}>
        <Pressable
          style={StyleSheet.flatten([styles.modalScrim])}
          onPress={() => setEditingItem(null)}
        />
        <View
          style={[
            styles.modalSheet,
            { backgroundColor: theme.surface, borderColor: theme.borderStrong },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: theme.ink }]}>
              Edit Item
            </Text>
            <Pressable
              onPress={() => setEditingItem(null)}
              style={styles.inlineIconBtn}
            >
              <X size={18} color={theme.inkSecondary} strokeWidth={2} />
            </Pressable>
          </View>

          <View style={styles.modalBody}>
            <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
              Item Name
            </Text>
            <TextInput
              value={editingItem.name}
              onChangeText={(val) =>
                setEditingItem({ ...editingItem, name: val })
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

            <View style={styles.modalRowTwo}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
                  Quantity
                </Text>
                <TextInput
                  value={editingItem.quantity}
                  onChangeText={(val) =>
                    setEditingItem({ ...editingItem, quantity: val })
                  }
                  keyboardType="decimal-pad"
                  style={[
                    styles.modalInput,
                    {
                      color: theme.ink,
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                    },
                  ]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
                  Unit
                </Text>
                <TextInput
                  value={editingItem.unit}
                  onChangeText={(val) =>
                    setEditingItem({ ...editingItem, unit: val })
                  }
                  style={[
                    styles.modalInput,
                    {
                      color: theme.ink,
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                    },
                  ]}
                />
              </View>
            </View>

            <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
              Aisle / Category
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.horizontalScroll}
              contentContainerStyle={styles.categorySelectRow}
            >
              {SHOPPING_CATEGORIES.map((cat) => {
                const active = editingItem.category === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() =>
                      setEditingItem({ ...editingItem, category: cat })
                    }
                    style={[
                      styles.catPill,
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
                        styles.catPillText,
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
              value={editingItem.note}
              onChangeText={(val) =>
                setEditingItem({ ...editingItem, note: val })
              }
              dir="auto"
              placeholder="Brand, aisle, preference..."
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
                onPress={() =>
                  setEditingItem({
                    ...editingItem,
                    priority:
                      editingItem.priority === 'urgent' ? 'normal' : 'urgent',
                  })
                }
                style={[
                  styles.urgentToggle,
                  {
                    backgroundColor:
                      editingItem.priority === 'urgent'
                        ? theme.amberSoft
                        : theme.surfaceSubtle,
                    borderColor:
                      editingItem.priority === 'urgent'
                        ? theme.amber
                        : theme.border,
                  },
                ]}
              >
                <Flag
                  size={13}
                  color={
                    editingItem.priority === 'urgent'
                      ? theme.amberText
                      : theme.inkSecondary
                  }
                  strokeWidth={2}
                />
                <Text
                  style={[
                    styles.urgentToggleText,
                    {
                      color:
                        editingItem.priority === 'urgent'
                          ? theme.amberText
                          : theme.inkSecondary,
                    },
                  ]}
                >
                  Priority item
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  if (editingItem.name.trim()) {
                    store.updateShoppingItem(editingItem.id, {
                      name: editingItem.name.trim(),
                      quantity: editingItem.quantity.trim() || '1',
                      unit: editingItem.unit.trim(),
                      category: editingItem.category,
                      note: editingItem.note.trim(),
                      priority: editingItem.priority,
                    });
                  }
                  setEditingItem(null);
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

  // --- TABLETOP POSE (Upper half = List view, Lower flat half = Controls & Composer) ---
  if (layout.isTabletop && !embeddedCompact) {
    return (
      <View style={[styles.root, { backgroundColor: theme.bg }]}>
        <ScrollView
          style={{ height: layout.topSegmentHeight, flexGrow: 0 }}
          contentContainerStyle={styles.paneScrollPad}
        >
          <View style={styles.compactHeader}>
            <Text role="heading" style={[styles.pageTitle, { color: theme.ink }]}>
              {activeList?.name ?? 'Shopping'}
            </Text>
            <Text style={[styles.progressMeta, { color: theme.inkSecondary }]}>
              {totalPendingCount} remaining
            </Text>
          </View>
          {renderChecklistContent()}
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
        >
          {renderListTabs()}
          <View style={{ height: 10 }} />
          {renderQuickAddComposer(true)}
          <View style={{ height: 10 }} />
          {renderCategoryFilters()}
        </ScrollView>
        {renderEditSheet()}
      </View>
    );
  }

  // --- UNFOLDED DUAL-PANE VIEW (iPhone Duo 7.6" Inner Display / Book Pose) ---
  if (useSplitView) {
    return (
      <View style={[styles.dualRoot, { backgroundColor: theme.bg }]}>
        {/* Left Pane — Ends cleanly before the fold axis */}
        <View
          style={[
            styles.leftPane,
            {
              width: layout.leftPaneWidth,
              backgroundColor: theme.bg,
            },
          ]}
        >
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.paneScrollPad}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.paneHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text role="heading" style={[styles.pageTitle, { color: theme.ink }]}>
                  Shopping
                </Text>
                <Text style={[styles.subtitle, { color: theme.inkSecondary }]}>
                  {totalPendingCount} to pick up · {totalCheckedCount} in basket
                </Text>
              </View>
              <Pressable
                nativeID="shopping-share-btn"
                accessibilityRole="button"
                onPress={handleShareList}
                style={({ pressed }) => [
                  styles.headerActionBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Share2 size={14} color={theme.inkSecondary} strokeWidth={1.85} />
                <Text
                  style={[styles.headerActionText, { color: theme.inkSecondary }]}
                >
                  {shareFeedback ?? 'Share'}
                </Text>
              </Pressable>
            </View>

            {/* Slim completion bar */}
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

            {/* Lists selector */}
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
                  LISTS
                </Text>
                {store.shoppingLists.length > 1 && activeList && (
                  <Pressable
                    onPress={() => store.deleteShoppingList(activeList.id)}
                    style={styles.subtleActionBtn}
                  >
                    <Text style={[styles.deleteListLink, { color: theme.inkMuted }]}>
                      Remove “{activeList.name}”
                    </Text>
                  </Pressable>
                )}
              </View>
              {renderListTabs()}
            </View>

            {/* Full Quick-Add Composer on the left side of the fold */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
                ADD ITEM
              </Text>
              {renderQuickAddComposer(true)}
            </View>

            {/* Aisle filter */}
            {presentCategories.length > 1 && (
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
                  FILTER BY AISLE
                </Text>
                {renderCategoryFilters()}
              </View>
            )}
          </ScrollView>
        </View>

        {/* Center Fold Seam */}
        <View
          style={[
            styles.foldSeam,
            {
              width: layout.hingeGutter,
              backgroundColor: theme.foldDivider,
            },
          ]}
        />

        {/* Right Pane — Active Checklist */}
        <View style={[styles.rightPane, { backgroundColor: theme.bg }]}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.paneScrollPad}
            keyboardShouldPersistTaps="handled"
          >
          <View style={styles.rightPaneTopRow}>
            <Text style={[styles.rightPaneTitle, { color: theme.ink }]}>
              {activeList?.name ?? 'Checklist'}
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
          {renderChecklistContent()}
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
              Shopping
            </Text>
            <Text style={[styles.subtitle, { color: theme.inkSecondary }]}>
              {totalPendingCount} remaining
              {totalCheckedCount > 0 ? ` · ${totalCheckedCount} in basket` : ''}
            </Text>
          </View>

          <Pressable
            nativeID="shopping-share-compact-btn"
            accessibilityRole="button"
            onPress={handleShareList}
            style={({ pressed }) => [
              styles.headerActionBtn,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Share2 size={14} color={theme.inkSecondary} strokeWidth={1.85} />
            <Text
              style={[styles.headerActionText, { color: theme.inkSecondary }]}
            >
              {shareFeedback ?? 'Share'}
            </Text>
          </Pressable>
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

        {renderListTabs()}

        <View style={{ height: 10 }} />
        {renderQuickAddComposer(false)}

        {presentCategories.length > 1 && (
          <View style={{ marginTop: 10 }}>{renderCategoryFilters()}</View>
        )}

        <View style={{ height: 14 }} />
        {renderChecklistContent()}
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
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
    cursor: 'pointer',
  },
  headerActionText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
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
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionKicker: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  deleteListLink: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
  },
  listTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  listTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
    cursor: 'pointer',
  },
  listTabText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
  },
  listTabCount: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    fontWeight: '500',
  },
  addListChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    cursor: 'pointer',
  },
  addListText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '500',
  },
  newListInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingLeft: 10,
    paddingRight: 4,
    height: 34,
  },
  newListInput: {
    width: 110,
    fontFamily: FONT_SANS,
    fontSize: 13,
    outlineStyle: 'none',
  },
  inlineIconBtn: {
    padding: 5,
    cursor: 'pointer',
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
    fontSize: 14.5,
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
    gap: 10,
  },
  qtyUnitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.xs,
    borderWidth: 1,
    height: 32,
  },
  stepperBtn: {
    width: 28,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  qtyInput: {
    width: 36,
    textAlign: 'center',
    fontFamily: FONT_MONO,
    fontSize: 13,
    fontWeight: '500',
    outlineStyle: 'none',
  },
  unitRow: {
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
  },
  unitPill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  unitText: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    fontWeight: '500',
  },
  urgentToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  urgentToggleText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  categorySelectRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  catPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  catPillText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
  },
  noteInput: {
    height: 36,
    borderRadius: RADII.xs,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontFamily: FONT_SANS,
    fontSize: 13,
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
  checklistContent: {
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
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    gap: 8,
  },
  itemMainPress: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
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
  },
  itemTextBlock: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  itemTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  itemName: {
    fontFamily: FONT_SANS,
    fontSize: 14.5,
    fontWeight: '500',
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
  itemNote: {
    fontFamily: FONT_SANS,
    fontSize: 12,
  },
  itemRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  qtyBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADII.xs,
  },
  qtyBadgeText: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    fontWeight: '500',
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
  checkedSection: {
    gap: 8,
    marginTop: 4,
  },
  checkedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  checkedToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    cursor: 'pointer',
  },
  checkedHeading: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  checkedBulkActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    fontSize: 14.5,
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
