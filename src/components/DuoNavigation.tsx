import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Columns2,
  ListTodo,
  MessageSquare,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react';
import { APP_MODULES } from '../config/modules';
import { useTheme } from '../context/ThemeContext';
import type { DuoLayoutState } from '../hooks/useDuoLayout';
import { FONT_SANS, RADII } from '../theme/tokens';
import type { AppModuleId } from '../types/models';

interface DuoNavigationProps {
  activeModule: AppModuleId;
  onSelectModule: (module: AppModuleId) => void;
  assistantOpen: boolean;
  onToggleAssistant: () => void;
  layout: DuoLayoutState;
  pendingShoppingCount: number;
  activeTodoCount: number;
  dueFollowUpCount: number;
}

function renderIcon(id: AppModuleId, color: string, size: number) {
  switch (id) {
    case 'shopping':
      return <ShoppingBag size={size} color={color} strokeWidth={1.85} />;
    case 'todos':
      return <ListTodo size={size} color={color} strokeWidth={1.85} />;
    case 'finance':
      return <Wallet size={size} color={color} strokeWidth={1.85} />;
    case 'crm':
      return <Users size={size} color={color} strokeWidth={1.85} />;
    case 'duo-split':
      return <Columns2 size={size} color={color} strokeWidth={1.85} />;
    case 'settings':
      return <Settings size={size} color={color} strokeWidth={1.85} />;
  }
}

/**
 * Adaptive navigation modeled after Apple HIG for iPhone Duo:
 * - Unfolded / inner landscape: Vertical left rail (64px) with Assistant toggle in footer.
 * - Outer compact (5.4" closed): Solid 5-tab bottom bar (~90px per tab on 466px width).
 */
export const DuoNavigation: React.FC<DuoNavigationProps> = ({
  activeModule,
  onSelectModule,
  assistantOpen,
  onToggleAssistant,
  layout,
  pendingShoppingCount,
  activeTodoCount,
  dueFollowUpCount,
}) => {
  const { theme } = useTheme();

  const visibleModules = APP_MODULES.filter((m) =>
    m.dualPaneOnly ? layout.isDualPane : true,
  );

  const getBadgeCount = (id: AppModuleId): number => {
    if (id === 'shopping') return pendingShoppingCount;
    if (id === 'todos') return activeTodoCount;
    if (id === 'crm') return dueFollowUpCount;
    return 0;
  };

  if (layout.useSideRail) {
    const primaryModules = visibleModules.filter((m) => !m.footer);
    const footerModules = visibleModules.filter((m) => m.footer);
    const isRight = layout.railEdge === 'right';
    const hasSystemHeaderAbove = layout.railTopClearance > 60;

    return (
      <View
        role="navigation"
        accessibilityLabel="Primary navigation"
        style={[
          styles.rail,
          {
            width: layout.railWidth,
            backgroundColor: theme.railBg,
            borderRightWidth: isRight ? 0 : 1,
            borderLeftWidth: isRight ? 1 : 0,
            borderRightColor: theme.border,
            borderLeftColor: theme.border,
            paddingTop: layout.railTopClearance,
            paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 10px)',
          },
        ]}
      >
        {!hasSystemHeaderAbove && (
          <View style={styles.railBrandWrap}>
            <View style={[styles.brandMark, { backgroundColor: theme.accent }]}>
              <Text style={[styles.brandLetter, { color: theme.accentInk }]}>L</Text>
            </View>
          </View>
        )}

        <View style={styles.railGroup}>
          {primaryModules.map((mod) => {
            const active = activeModule === mod.id;
            const badge = getBadgeCount(mod.id);
            const iconColor = active ? theme.accentText : theme.inkSecondary;

            return (
              <Pressable
                key={mod.id}
                nativeID={`nav-rail-${mod.id}`}
                accessibilityRole="tab"
                accessibilityLabel={mod.label}
                accessibilityState={{ selected: active }}
                onPress={() => onSelectModule(mod.id)}
                style={({ pressed }) => [
                  styles.railItem,
                  {
                    backgroundColor: active ? theme.accentSoft : 'transparent',
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <View style={styles.iconBox}>
                  {renderIcon(mod.id, iconColor, 19)}
                  {badge > 0 && (
                    <View
                      style={[
                        styles.railBadgeDot,
                        {
                          backgroundColor:
                            mod.id === 'crm' ? theme.amber : theme.accent,
                          borderColor: theme.railBg,
                        },
                      ]}
                    />
                  )}
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.railLabel,
                    {
                      color: active ? theme.accentText : theme.inkSecondary,
                      fontWeight: active ? '600' : '500',
                    },
                  ]}
                >
                  {mod.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.railFooter, { paddingBottom: 10 }]}>
          <Pressable
            nativeID="nav-rail-assistant"
            accessibilityRole="button"
            accessibilityLabel="Toggle LifeApp Assistant"
            onPress={onToggleAssistant}
            style={({ pressed }) => [
              styles.railItem,
              {
                backgroundColor: assistantOpen
                  ? theme.accent
                  : theme.surfaceSubtle,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <MessageSquare
              size={18}
              color={assistantOpen ? theme.accentInk : theme.ink}
              strokeWidth={1.9}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.railLabel,
                {
                  color: assistantOpen ? theme.accentInk : theme.ink,
                  fontWeight: '600',
                },
              ]}
            >
              Chat
            </Text>
          </Pressable>

          {footerModules.map((mod) => {
            const active = activeModule === mod.id;
            const iconColor = active ? theme.accentText : theme.inkSecondary;
            return (
              <Pressable
                key={mod.id}
                nativeID={`nav-rail-${mod.id}`}
                accessibilityRole="tab"
                accessibilityLabel={mod.label}
                accessibilityState={{ selected: active }}
                onPress={() => onSelectModule(mod.id)}
                style={({ pressed }) => [
                  styles.railItem,
                  {
                    backgroundColor: active ? theme.accentSoft : 'transparent',
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                {renderIcon(mod.id, iconColor, 18)}
                <Text
                  numberOfLines={1}
                  style={[
                    styles.railLabel,
                    {
                      color: active ? theme.accentText : theme.inkSecondary,
                      fontWeight: active ? '600' : '500',
                    },
                  ]}
                >
                  {mod.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  // Outer compact display (466 x 678 folded iPhone Duo) — 5 crisp bottom tabs
  return (
    <View
      role="navigation"
      accessibilityLabel="Primary navigation"
      style={[
        styles.bottomBar,
        {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 8px)',
        },
      ]}
    >
      {visibleModules.map((mod) => {
        const active = activeModule === mod.id;
        const badge = getBadgeCount(mod.id);
        const iconColor = active ? theme.accentText : theme.inkMuted;

        return (
          <Pressable
            key={mod.id}
            nativeID={`nav-tab-${mod.id}`}
            accessibilityRole="tab"
            accessibilityLabel={mod.label}
            accessibilityState={{ selected: active }}
            onPress={() => onSelectModule(mod.id)}
            style={({ pressed }) => [
              styles.bottomTab,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <View
              style={[
                styles.bottomTabPill,
                {
                  backgroundColor: active ? theme.accentSoft : 'transparent',
                },
              ]}
            >
              {renderIcon(mod.id, iconColor, 19)}
              {badge > 0 && (
                <View
                  style={[
                    styles.bottomBadge,
                    {
                      backgroundColor:
                        mod.id === 'crm' ? theme.amber : theme.accent,
                    },
                  ]}
                >
                  <Text style={styles.bottomBadgeText}>
                    {badge > 99 ? '99+' : badge}
                  </Text>
                </View>
              )}
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.bottomTabLabel,
                {
                  color: active ? theme.accentText : theme.inkMuted,
                  fontWeight: active ? '600' : '500',
                },
              ]}
            >
              {mod.shortLabel}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  rail: {
    height: '100%',
    borderRightWidth: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingHorizontal: 6,
    flexShrink: 0,
  },
  railBrandWrap: {
    marginBottom: 10,
    alignItems: 'center',
  },
  brandMark: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLetter: {
    fontFamily: FONT_SANS,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  railGroup: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    gap: 4,
  },
  railFooter: {
    width: '100%',
    alignItems: 'center',
    gap: 4,
  },
  railItem: {
    width: 52,
    paddingVertical: 6.5,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    cursor: 'pointer',
  },
  iconBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  railBadgeDot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  railLabel: {
    fontFamily: FONT_SANS,
    fontSize: 10,
    letterSpacing: 0.1,
  },
  bottomBar: {
    width: '100%',
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 6,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'space-around',
    flexShrink: 0,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    gap: 3,
    cursor: 'pointer',
  },
  bottomTabPill: {
    position: 'relative',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBadge: {
    position: 'absolute',
    top: 0,
    right: 2,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    paddingHorizontal: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBadgeText: {
    color: '#FFFFFF',
    fontFamily: FONT_SANS,
    fontSize: 9,
    fontWeight: '700',
  },
  bottomTabLabel: {
    fontFamily: FONT_SANS,
    fontSize: 10.5,
  },
});
