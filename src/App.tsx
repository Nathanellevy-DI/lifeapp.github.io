import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MessageSquare } from 'lucide-react';
import { AssistantDrawer } from './components/AssistantDrawer';
import { DuoNavigation } from './components/DuoNavigation';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { useDuoLayout } from './hooks/useDuoLayout';
import { ArmyCrmModule } from './modules/crm/ArmyCrmModule';
import { FinanceModule } from './modules/finance/FinanceModule';
import { SettingsModule } from './modules/settings/SettingsModule';
import { ShoppingModule } from './modules/shopping/ShoppingModule';
import { TodoModule } from './modules/todos/TodoModule';
import { useAppStore, type AppStore } from './store/useAppStore';
import { FONT_SANS, RADII } from './theme/tokens';
import type { AppModuleId } from './types/models';

type SplitPaneModule = 'shopping' | 'todos' | 'finance' | 'crm';

const SPLIT_OPTIONS: ReadonlyArray<{ id: SplitPaneModule; label: string }> = [
  { id: 'shopping', label: 'Shop' },
  { id: 'todos', label: 'To-Do' },
  { id: 'finance', label: 'Money' },
  { id: 'crm', label: 'CRM' },
];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

const AppShell: React.FC<{ store: AppStore }> = ({ store }) => {
  const { theme } = useTheme();
  const layout = useDuoLayout(store.settings.navPosition ?? 'auto');
  const [activeModule, setActiveModule] = useState<AppModuleId>(
    store.settings.defaultModule,
  );
  const [lastSingleModule, setLastSingleModule] = useState<SplitPaneModule>(
    'shopping',
  );
  const [leftSplitModule, setLeftSplitModule] = useState<SplitPaneModule>('finance');
  const [rightSplitModule, setRightSplitModule] = useState<SplitPaneModule>('todos');
  const [assistantOpen, setAssistantOpen] = useState<boolean>(
    () => store.settings.openOnAssistant ?? true,
  );

  // If iPhone Duo folds shut while in Duo Split mode, seamlessly fall back to last focused module
  useEffect(() => {
    if (!layout.isDualPane && activeModule === 'duo-split') {
      setActiveModule(lastSingleModule);
    }
  }, [layout.isDualPane, activeModule, lastSingleModule]);

  const handleSelectModule = (mod: AppModuleId) => {
    if (
      mod === 'shopping' ||
      mod === 'todos' ||
      mod === 'finance' ||
      mod === 'crm'
    ) {
      setLastSingleModule(mod);
    }
    setActiveModule(mod);
  };

  const pendingShoppingCount = useMemo(
    () => store.shoppingItems.filter((i) => !i.checked).length,
    [store.shoppingItems],
  );

  const activeTodoCount = useMemo(
    () => store.todos.filter((t) => !t.completed).length,
    [store.todos],
  );

  const dueFollowUpCount = useMemo(() => {
    const today = todayIso();
    return store.contacts.filter(
      (c) => !!c.followUpDate && c.followUpDate <= today,
    ).length;
  }, [store.contacts]);

  const renderSplitPane = (mod: SplitPaneModule) => {
    if (mod === 'shopping') {
      return <ShoppingModule store={store} layout={layout} embeddedCompact />;
    }
    if (mod === 'todos') {
      return <TodoModule store={store} layout={layout} embeddedCompact />;
    }
    if (mod === 'finance') {
      return <FinanceModule store={store} layout={layout} embeddedCompact />;
    }
    return <ArmyCrmModule store={store} layout={layout} embeddedCompact />;
  };

  const renderSplitBar = (
    side: 'left' | 'right',
    current: SplitPaneModule,
    onChange: (next: SplitPaneModule) => void,
  ) => (
    <View
      style={[
        styles.splitBar,
        {
          backgroundColor: theme.railBg,
          borderBottomColor: theme.border,
        },
      ]}
    >
      {SPLIT_OPTIONS.map((opt) => {
        const active = current === opt.id;
        return (
          <Pressable
            key={opt.id}
            nativeID={`duo-split-${side}-${opt.id}`}
            onPress={() => onChange(opt.id)}
            style={({ pressed }) => [
              styles.splitBarPill,
              {
                backgroundColor: active ? theme.surface : 'transparent',
                borderColor: active ? theme.border : 'transparent',
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.splitBarText,
                {
                  color: active ? theme.ink : theme.inkMuted,
                  fontWeight: active ? '600' : '500',
                },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const renderMainContent = () => {
    if (activeModule === 'duo-split' && layout.isDualPane) {
      return (
        <View style={styles.duoSplitContainer}>
          <View
            style={{
              width: layout.leftPaneWidth,
              height: '100%',
              flexGrow: 0,
              flexShrink: 0,
              overflow: 'hidden',
            }}
          >
            {renderSplitBar('left', leftSplitModule, setLeftSplitModule)}
            <View style={{ flex: 1, minHeight: 0 }}>
              {renderSplitPane(leftSplitModule)}
            </View>
          </View>
          <View
            style={[
              styles.foldSeam,
              {
                width: layout.hingeGutter,
                backgroundColor: theme.foldDivider,
              },
            ]}
          />
          <View style={{ flex: 1, minWidth: 0, height: '100%', overflow: 'hidden' }}>
            {renderSplitBar('right', rightSplitModule, setRightSplitModule)}
            <View style={{ flex: 1, minHeight: 0 }}>
              {renderSplitPane(rightSplitModule)}
            </View>
          </View>
        </View>
      );
    }

    if (activeModule === 'todos') {
      return <TodoModule store={store} layout={layout} />;
    }

    if (activeModule === 'finance') {
      return <FinanceModule store={store} layout={layout} />;
    }

    if (activeModule === 'crm') {
      return <ArmyCrmModule store={store} layout={layout} />;
    }

    if (activeModule === 'settings') {
      return <SettingsModule store={store} layout={layout} />;
    }

    return <ShoppingModule store={store} layout={layout} />;
  };

  // Let the side rail absorb its own edge safe-area inset so zero screen width is wasted!
  const shellPaddingLeft =
    layout.railEdge === 'left' ? 0 : 'env(safe-area-inset-left, 0px)';
  const shellPaddingRight =
    layout.railEdge === 'right' ? 0 : 'env(safe-area-inset-right, 0px)';
  const contentPaddingTop = 'env(safe-area-inset-top, 0px)';

  return (
    <View
      style={[
        styles.shell,
        {
          backgroundColor: theme.bg,
          flexDirection: layout.useSideRail ? 'row' : 'column',
          paddingLeft: shellPaddingLeft,
          paddingRight: shellPaddingRight,
        },
      ]}
    >
      {layout.railEdge === 'left' && (
        <DuoNavigation
          activeModule={activeModule}
          onSelectModule={handleSelectModule}
          assistantOpen={assistantOpen}
          onToggleAssistant={() => setAssistantOpen((p) => !p)}
          layout={layout}
          pendingShoppingCount={pendingShoppingCount}
          activeTodoCount={activeTodoCount}
          dueFollowUpCount={dueFollowUpCount}
        />
      )}

      <View
        role="main"
        style={[
          styles.content,
          {
            paddingTop: contentPaddingTop,
          },
        ]}
      >
        {renderMainContent()}

        {/* Bottom-bar mode Assistant button (only needed when side rail is disabled) */}
        {!layout.useSideRail && !assistantOpen && (
          <Pressable
            nativeID="assistant-fab-btn"
            accessibilityRole="button"
            accessibilityLabel="Open LifeApp Assistant"
            onPress={() => setAssistantOpen(true)}
            style={({ pressed }) => [
              styles.compactAssistantBtn,
              {
                backgroundColor: theme.accent,
                borderColor: theme.borderStrong,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <MessageSquare size={16} color={theme.accentInk} strokeWidth={2.1} />
          </Pressable>
        )}
      </View>

      {layout.railEdge === 'right' && (
        <DuoNavigation
          activeModule={activeModule}
          onSelectModule={handleSelectModule}
          assistantOpen={assistantOpen}
          onToggleAssistant={() => setAssistantOpen((p) => !p)}
          layout={layout}
          pendingShoppingCount={pendingShoppingCount}
          activeTodoCount={activeTodoCount}
          dueFollowUpCount={dueFollowUpCount}
        />
      )}

      {layout.railEdge === 'bottom' && (
        <DuoNavigation
          activeModule={activeModule}
          onSelectModule={handleSelectModule}
          assistantOpen={assistantOpen}
          onToggleAssistant={() => setAssistantOpen((p) => !p)}
          layout={layout}
          pendingShoppingCount={pendingShoppingCount}
          activeTodoCount={activeTodoCount}
          dueFollowUpCount={dueFollowUpCount}
        />
      )}

      <AssistantDrawer
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        store={store}
        layout={layout}
        onNavigateModule={handleSelectModule}
      />
    </View>
  );
};

export const App: React.FC = () => {
  const store = useAppStore();

  return (
    <ThemeProvider
      preference={store.settings.theme}
      onChangePreference={(theme) => store.updateSettings({ theme })}
    >
      <AppShell store={store} />
    </ThemeProvider>
  );
};

const styles = StyleSheet.create({
  shell: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  content: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  duoSplitContainer: {
    flex: 1,
    flexDirection: 'row',
    height: '100%',
  },
  foldSeam: {
    height: '100%',
    flexShrink: 0,
  },
  splitBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    flexShrink: 0,
  },
  splitBarPill: {
    flex: 1,
    height: 27,
    borderRadius: RADII.xs,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  splitBarText: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
  },
  compactAssistantBtn: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
    cursor: 'pointer',
  },
});

export default App;
