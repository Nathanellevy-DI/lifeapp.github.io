import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DuoNavigation } from './components/DuoNavigation';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { useDuoLayout } from './hooks/useDuoLayout';
import { ArmyCrmModule } from './modules/crm/ArmyCrmModule';
import { SettingsModule } from './modules/settings/SettingsModule';
import { ShoppingModule } from './modules/shopping/ShoppingModule';
import { useAppStore, type AppStore } from './store/useAppStore';
import type { AppModuleId } from './types/models';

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
  const [lastSingleModule, setLastSingleModule] = useState<'shopping' | 'crm'>(
    'shopping',
  );

  // If iPhone Duo folds shut while in Duo Split mode, seamlessly fall back to last focused module
  useEffect(() => {
    if (!layout.isDualPane && activeModule === 'duo-split') {
      setActiveModule(lastSingleModule);
    }
  }, [layout.isDualPane, activeModule, lastSingleModule]);

  const handleSelectModule = (mod: AppModuleId) => {
    if (mod === 'shopping' || mod === 'crm') {
      setLastSingleModule(mod);
    }
    setActiveModule(mod);
  };

  const pendingShoppingCount = useMemo(
    () => store.shoppingItems.filter((i) => !i.checked).length,
    [store.shoppingItems],
  );

  const dueFollowUpCount = useMemo(() => {
    const today = todayIso();
    return store.contacts.filter(
      (c) => !!c.followUpDate && c.followUpDate <= today,
    ).length;
  }, [store.contacts]);

  const renderMainContent = () => {
    if (activeModule === 'duo-split' && layout.isDualPane) {
      return (
        <View style={styles.duoSplitContainer}>
          <View style={{ width: layout.leftPaneWidth, height: '100%', flexShrink: 0 }}>
            <ShoppingModule store={store} layout={layout} embeddedCompact />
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
          <View style={{ flex: 1, height: '100%' }}>
            <ArmyCrmModule store={store} layout={layout} embeddedCompact />
          </View>
        </View>
      );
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
});

export default App;
