import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DuoNavigation } from './components/DuoNavigation';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { useDuoLayout } from './hooks/useDuoLayout';
import { ArmyCrmModule } from './modules/crm/ArmyCrmModule';
import { SettingsModule } from './modules/settings/SettingsModule';
import { ShoppingModule } from './modules/shopping/ShoppingModule';
import { TodoModule } from './modules/todos/TodoModule';
import { useAppStore, type AppStore } from './store/useAppStore';
import { FONT_SANS, RADII } from './theme/tokens';
import type { AppModuleId } from './types/models';

type SplitPaneModule = 'shopping' | 'todos' | 'crm';

const SPLIT_OPTIONS: ReadonlyArray<{ id: SplitPaneModule; label: string }> = [
  { id: 'shopping', label: 'Shopping' },
  { id: 'todos', label: 'To-Do' },
  { id: 'crm', label: 'Contacts' },
];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

const AppShell: React.FC<{ store: AppStore }> = ({ store }) => {
  const { theme } = useTheme();
  const layout = useDuoLayout();
  const [activeModule, setActiveModule] = useState<AppModuleId>(
    store.settings.defaultModule,
  );
  const [lastSingleModule, setLastSingleModule] = useState<SplitPaneModule>(
    'shopping',
  );
  const [leftSplitModule, setLeftSplitModule] = useState<SplitPaneModule>('todos');
  const [rightSplitModule, setRightSplitModule] = useState<SplitPaneModule>('crm');

  // If iPhone Duo folds shut while in Duo Split mode, seamlessly fall back to last focused module
  useEffect(() => {
    if (!layout.isDualPane && activeModule === 'duo-split') {
      setActiveModule(lastSingleModule);
    }
  }, [layout.isDualPane, activeModule, lastSingleModule]);

  const handleSelectModule = (mod: AppModuleId) => {
    if (mod === 'shopping' || mod === 'todos' || mod === 'crm') {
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

    if (activeModule === 'crm') {
      return <ArmyCrmModule store={store} layout={layout} />;
    }

    if (activeModule === 'settings') {
      return <SettingsModule store={store} layout={layout} />;
    }

    return <ShoppingModule store={store} layout={layout} />;
  };

  return (
    <View
      style={[
        styles.shell,
        {
          backgroundColor: theme.bg,
          flexDirection: layout.useSideRail ? 'row' : 'column',
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingLeft: 'env(safe-area-inset-left, 0px)',
          paddingRight: 'env(safe-area-inset-right, 0px)',
        },
      ]}
    >
      {layout.useSideRail && (
        <DuoNavigation
          activeModule={activeModule}
          onSelectModule={handleSelectModule}
          layout={layout}
          pendingShoppingCount={pendingShoppingCount}
          activeTodoCount={activeTodoCount}
          dueFollowUpCount={dueFollowUpCount}
        />
      )}

      <View role="main" style={styles.content}>
        {renderMainContent()}
      </View>

      {!layout.useSideRail && (
        <DuoNavigation
          activeModule={activeModule}
          onSelectModule={handleSelectModule}
          layout={layout}
          pendingShoppingCount={pendingShoppingCount}
          activeTodoCount={activeTodoCount}
          dueFollowUpCount={dueFollowUpCount}
        />
      )}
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
    fontSize: 12,
  },
});

export default App;
