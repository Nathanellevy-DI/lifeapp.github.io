import React, { useRef, useState } from 'react';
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
  Download,
  Monitor,
  Moon,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import type { DuoLayoutState } from '../../hooks/useDuoLayout';
import type { AppStore } from '../../store/useAppStore';
import { FONT_MONO, FONT_SANS, RADII } from '../../theme/tokens';
import {
  CURRENCY_SYMBOLS,
  type CurrencyCode,
  type ThemePreference,
} from '../../types/models';
import {
  testGeminiConnection,
  testOpenRouterConnection,
} from '../../utils/assistantEngine';

interface SettingsModuleProps {
  store: AppStore;
  layout: DuoLayoutState;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  store,
  layout,
}) => {
  const { theme, preference, setPreference } = useTheme();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [keyTestResult, setKeyTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testingOpenRouter, setTestingOpenRouter] = useState(false);
  const [openRouterTestResult, setOpenRouterTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 2600);
  };

  const handleExportBackup = () => {
    const snapshot = store.exportSnapshot();
    const json = JSON.stringify(snapshot, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeapp-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashStatus('Backup downloaded.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = store.importSnapshot(String(reader.result ?? ''));
      flashStatus(result.message);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const themeOptions: Array<{
    id: ThemePreference;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'system',
      label: 'System',
      icon: (
        <Monitor
          size={14}
          color={preference === 'system' ? theme.accentInk : theme.inkSecondary}
          strokeWidth={1.9}
        />
      ),
    },
    {
      id: 'light',
      label: 'Star White',
      icon: (
        <Sun
          size={14}
          color={preference === 'light' ? theme.accentInk : theme.inkSecondary}
          strokeWidth={1.9}
        />
      ),
    },
    {
      id: 'dark',
      label: 'Night Sky',
      icon: (
        <Moon
          size={14}
          color={preference === 'dark' ? theme.accentInk : theme.inkSecondary}
          strokeWidth={1.9}
        />
      ),
    },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.scrollPad}
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <Text role="heading" style={[styles.pageTitle, { color: theme.ink }]}>
            Settings
          </Text>
          <Text style={[styles.subtitle, { color: theme.inkSecondary }]}>
            Display preferences, iPhone Duo posture status, and local data backup
          </Text>
        </View>

        {!!statusMessage && (
          <View
            style={[
              styles.toast,
              {
                backgroundColor: theme.accentSoft,
                borderColor: theme.accent,
              },
            ]}
          >
            <Check size={15} color={theme.accentText} strokeWidth={2.2} />
            <Text style={[styles.toastText, { color: theme.accentText }]}>
              {statusMessage}
            </Text>
          </View>
        )}

        {/* Appearance */}
        <View style={styles.section}>
          <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
            APPEARANCE
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.cardRowVertical}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>
                Color Theme
              </Text>
              <View style={styles.segmentedRow}>
                {themeOptions.map((opt) => {
                  const active = preference === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      nativeID={`settings-theme-${opt.id}`}
                      onPress={() => setPreference(opt.id)}
                      style={[
                        styles.segmentBtn,
                        {
                          backgroundColor: active
                            ? theme.accent
                            : theme.surfaceSubtle,
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      {opt.icon}
                      <Text
                        style={[
                          styles.segmentText,
                          {
                            color: active
                              ? theme.accentInk
                              : theme.inkSecondary,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View
              style={[
                styles.divider,
                { backgroundColor: theme.border },
              ]}
            />

            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Navigation Bar Position
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Auto uses the bottom tab bar when folded and the left vertical
                  rail when unfolded
                </Text>
              </View>
              <View style={styles.segmentedRow}>
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'right', label: 'Right' },
                    { id: 'left', label: 'Left' },
                    { id: 'bottom', label: 'Bottom' },
                  ] as const
                ).map((pos) => {
                  const active = (store.settings.navPosition ?? 'auto') === pos.id;
                  return (
                    <Pressable
                      key={pos.id}
                      nativeID={`settings-nav-${pos.id}`}
                      onPress={() => store.updateSettings({ navPosition: pos.id })}
                      style={[
                        styles.segmentBtn,
                        {
                          backgroundColor: active
                            ? theme.accentSoft
                            : theme.surfaceSubtle,
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          {
                            color: active
                              ? theme.accentText
                              : theme.inkSecondary,
                          },
                        ]}
                      >
                        {pos.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View
              style={[
                styles.divider,
                { backgroundColor: theme.border },
              ]}
            />

            <Pressable
              onPress={() =>
                store.updateSettings({
                  compactDensity: !store.settings.compactDensity,
                })
              }
              style={styles.cardRow}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Compact list rows
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Fit more items on the 626 px unfolded viewport height
                </Text>
              </View>
              <View
                style={[
                  styles.switchTrack,
                  {
                    backgroundColor: store.settings.compactDensity
                      ? theme.accent
                      : theme.surfaceSubtle,
                    borderColor: store.settings.compactDensity
                      ? theme.accent
                      : theme.borderStrong,
                  },
                ]}
              >
                <View
                  style={[
                    styles.switchThumb,
                    {
                      backgroundColor: store.settings.compactDensity
                        ? '#FFFFFF'
                        : theme.inkMuted,
                      transform: [
                        {
                          translateX: store.settings.compactDensity ? 16 : 0,
                        },
                      ],
                    },
                  ]}
                />
              </View>
            </Pressable>
          </View>
        </View>

        {/* iPhone Duo Display Diagnostics */}
        <View style={styles.section}>
          <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
            IPHONE DUO DISPLAY
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.diagRow}>
              <View style={styles.diagLabelWrap}>
                <Smartphone size={14} color={theme.accentText} strokeWidth={2} />
                <Text style={[styles.diagLabel, { color: theme.inkSecondary }]}>
                  Active Profile
                </Text>
              </View>
              <Text style={[styles.diagValue, { color: theme.ink }]}>
                {layout.deviceProfileLabel}
              </Text>
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.diagRow}>
              <Text style={[styles.diagLabel, { color: theme.inkSecondary }]}>
                CSS Viewport
              </Text>
              <Text
                style={[
                  styles.diagValue,
                  { color: theme.ink, fontFamily: FONT_MONO },
                ]}
              >
                {Math.round(layout.width)} × {Math.round(layout.height)} px
              </Text>
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.diagRow}>
              <Text style={[styles.diagLabel, { color: theme.inkSecondary }]}>
                Navigation Chrome
              </Text>
              <Text style={[styles.diagValue, { color: theme.ink }]}>
                {layout.railEdge === 'right'
                  ? 'Right Side Rail (Duo)'
                  : layout.railEdge === 'left'
                    ? 'Left Side Rail'
                    : 'Bottom Tab Bar'}
              </Text>
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.diagRow}>
              <Text style={[styles.diagLabel, { color: theme.inkSecondary }]}>
                Fold / Segments API
              </Text>
              <Text
                style={[
                  styles.diagValue,
                  { color: theme.ink, fontFamily: FONT_MONO },
                ]}
              >
                {layout.hasNativeSegments
                  ? 'Native Segments Active'
                  : 'Responsive Fold Fallback'}
              </Text>
            </View>

            {layout.isStylusActive && (
              <>
                <View
                  style={[styles.divider, { backgroundColor: theme.border }]}
                />
                <View style={styles.diagRow}>
                  <Text
                    style={[styles.diagLabel, { color: theme.inkSecondary }]}
                  >
                    Apple Pencil
                  </Text>
                  <Text style={[styles.diagValue, { color: theme.accentText }]}>
                    Detected
                  </Text>
                </View>
              </>
            )}

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.tipBox}>
              <Text style={[styles.tipText, { color: theme.inkSecondary }]}>
                Tip for iPhone Duo: Add LifeApp to your Home Screen from Safari
                Share for full-screen standalone mode. For live Book &amp;
                Tabletop fold sensing in Safari 27.1+, enable “Device Posture
                API” and “Viewport Segments API” under Settings → Apps → Safari
                → Advanced → Feature Flags.
              </Text>
            </View>
          </View>
        </View>

        {/* Money & AI Providers */}
        <View style={styles.section}>
          <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
            MONEY &amp; AI PROVIDERS
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.cardRowVertical}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>
                Currency &amp; Monthly Savings Target
              </Text>
              <View style={styles.segmentedRow}>
                {(['ILS', 'USD', 'EUR'] as CurrencyCode[]).map((code) => {
                  const active = (store.settings.currency ?? 'ILS') === code;
                  return (
                    <Pressable
                      key={code}
                      onPress={() => store.updateSettings({ currency: code })}
                      style={[
                        styles.segmentBtn,
                        {
                          backgroundColor: active
                            ? theme.accent
                            : theme.surfaceSubtle,
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          {
                            color: active
                              ? theme.accentInk
                              : theme.inkSecondary,
                            fontFamily: FONT_MONO,
                          },
                        ]}
                      >
                        {CURRENCY_SYMBOLS[code]} {code}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.segmentedRow}>
                {[10, 20, 30, 40].map((pct) => {
                  const active =
                    (store.settings.savingsTargetPercent ?? 20) === pct;
                  return (
                    <Pressable
                      key={pct}
                      onPress={() =>
                        store.updateSettings({ savingsTargetPercent: pct })
                      }
                      style={[
                        styles.segmentBtn,
                        {
                          backgroundColor: active
                            ? theme.accentSoft
                            : theme.surfaceSubtle,
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          {
                            color: active
                              ? theme.accentText
                              : theme.inkSecondary,
                            fontFamily: FONT_MONO,
                          },
                        ]}
                      >
                        {pct}%
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Google Gemini API Key (Free Tier)
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Powers Gemini 3.8 Flash, 3.5 Flash-Lite, and Helium agents
                  (stored only on this device). Built-in quick commands also work
                  offline without a key.
                </Text>
              </View>
              <View style={styles.apiKeyRow}>
                <TextInput
                  nativeID="settings-gemini-key-input"
                  value={store.settings.geminiApiKey ?? ''}
                  onChangeText={(val) => {
                    store.updateSettings({ geminiApiKey: val.trim() });
                    setKeyTestResult(null);
                  }}
                  placeholder="AIza... (optional)"
                  placeholderTextColor={theme.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.apiKeyInput,
                    {
                      flex: 1,
                      color: theme.ink,
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                    },
                  ]}
                />
                <Pressable
                  nativeID="settings-test-gemini-btn"
                  accessibilityRole="button"
                  disabled={testingKey}
                  onPress={async () => {
                    setTestingKey(true);
                    setKeyTestResult(null);
                    const res = await testGeminiConnection(
                      store.settings.geminiApiKey ?? '',
                    );
                    setKeyTestResult({ ok: res.ok, message: res.message });
                    setTestingKey(false);
                  }}
                  style={({ pressed }) => [
                    styles.testKeyBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed || testingKey ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.testKeyBtnText, { color: theme.accentInk }]}>
                    {testingKey ? 'Testing...' : 'Test Key'}
                  </Text>
                </Pressable>
              </View>
              {keyTestResult && (
                <Text
                  style={[
                    styles.keyTestFeedback,
                    {
                      color: keyTestResult.ok ? theme.accentText : theme.danger,
                    },
                  ]}
                >
                  {keyTestResult.message}
                </Text>
              )}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  OpenRouter API Key (Kimi K2.5 / K3 &amp; Free Models)
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Get a free key at openrouter.ai/keys (no card needed for :free
                  models) to unlock Auto-Free, GLM 5.3, Nemotron 3.5, Intellect-4,
                  and Moonshot Kimi K2.5 / K3.
                </Text>
              </View>
              <View style={styles.apiKeyRow}>
                <TextInput
                  nativeID="settings-openrouter-key-input"
                  value={store.settings.openRouterApiKey ?? ''}
                  onChangeText={(val) => {
                    store.updateSettings({ openRouterApiKey: val.trim() });
                    setOpenRouterTestResult(null);
                  }}
                  placeholder="sk-or-v1-... (optional)"
                  placeholderTextColor={theme.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.apiKeyInput,
                    {
                      flex: 1,
                      color: theme.ink,
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                    },
                  ]}
                />
                <Pressable
                  nativeID="settings-test-openrouter-btn"
                  accessibilityRole="button"
                  disabled={testingOpenRouter}
                  onPress={async () => {
                    setTestingOpenRouter(true);
                    setOpenRouterTestResult(null);
                    const res = await testOpenRouterConnection(
                      store.settings.openRouterApiKey ?? '',
                    );
                    setOpenRouterTestResult({
                      ok: res.ok,
                      message: res.message,
                    });
                    setTestingOpenRouter(false);
                  }}
                  style={({ pressed }) => [
                    styles.testKeyBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed || testingOpenRouter ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.testKeyBtnText, { color: theme.accentInk }]}>
                    {testingOpenRouter ? 'Testing...' : 'Test Key'}
                  </Text>
                </Pressable>
              </View>
              {openRouterTestResult && (
                <Text
                  style={[
                    styles.keyTestFeedback,
                    {
                      color: openRouterTestResult.ok
                        ? theme.accentText
                        : theme.danger,
                    },
                  ]}
                >
                  {openRouterTestResult.message}
                </Text>
              )}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Custom OpenAI-Compatible Endpoint (Optional)
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Connect Groq, Cerebras, Together, Moonshot direct, or a local
                  Ollama/LM Studio server for custom agents.
                </Text>
              </View>
              <TextInput
                nativeID="settings-custom-url-input"
                value={store.settings.customApiBaseUrl ?? ''}
                onChangeText={(val) =>
                  store.updateSettings({ customApiBaseUrl: val.trim() })
                }
                placeholder="https://api.groq.com/openai/v1"
                placeholderTextColor={theme.inkMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.apiKeyInput,
                  {
                    color: theme.ink,
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                  },
                ]}
              />
              <TextInput
                nativeID="settings-custom-key-input"
                value={store.settings.customApiKey ?? ''}
                onChangeText={(val) =>
                  store.updateSettings({ customApiKey: val.trim() })
                }
                placeholder="Custom endpoint API key (optional)"
                placeholderTextColor={theme.inkMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.apiKeyInput,
                  {
                    color: theme.ink,
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                  },
                ]}
              />
            </View>
          </View>
        </View>

        {/* Data & Privacy */}
        <View style={styles.section}>
          <Text style={[styles.sectionKicker, { color: theme.inkMuted }]}>
            DATA &amp; BACKUP (100% LOCAL ON DEVICE)
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.backupActions}>
              <Pressable
                nativeID="settings-export-btn"
                onPress={handleExportBackup}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Download size={15} color={theme.accentText} strokeWidth={2} />
                <Text style={[styles.actionBtnText, { color: theme.ink }]}>
                  Export JSON
                </Text>
              </Pressable>

              <Pressable
                nativeID="settings-import-btn"
                onPress={() => fileInputRef.current?.click()}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <Upload size={15} color={theme.inkSecondary} strokeWidth={2} />
                <Text style={[styles.actionBtnText, { color: theme.ink }]}>
                  Restore JSON
                </Text>
              </Pressable>
            </View>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              style={{ display: 'none' }}
            />

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.cardRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Start with an empty workspace
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Clears starter shopping items, tasks, transactions, and sample
                  army contacts
                </Text>
              </View>
              {confirmReset ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Pressable
                    onPress={() => setConfirmReset(false)}
                    style={[
                      styles.miniBtn,
                      { backgroundColor: theme.surfaceSubtle },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniBtnText,
                        { color: theme.inkSecondary },
                      ]}
                    >
                      Cancel
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      store.clearSampleData();
                      setConfirmReset(false);
                      flashStatus('Workspace cleared.');
                    }}
                    style={[
                      styles.miniBtn,
                      { backgroundColor: theme.danger },
                    ]}
                  >
                    <Text style={[styles.miniBtnText, { color: '#FFFFFF' }]}>
                      Confirm
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={() => setConfirmReset(true)}
                  style={[
                    styles.miniBtn,
                    { backgroundColor: theme.dangerSoft },
                  ]}
                >
                  <Trash2 size={13} color={theme.danger} strokeWidth={2} />
                  <Text style={[styles.miniBtnText, { color: theme.danger }]}>
                    Clear All
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollPad: {
    padding: 18,
    paddingBottom: 36,
  },
  container: {
    width: '100%',
    maxWidth: 660,
    alignSelf: 'center',
    gap: 18,
  },
  header: {
    gap: 3,
  },
  pageTitle: {
    fontFamily: FONT_SANS,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.45,
  },
  subtitle: {
    fontFamily: FONT_SANS,
    fontSize: 13,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADII.sm,
    borderWidth: 1,
  },
  toastText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
  },
  section: {
    gap: 8,
  },
  sectionKicker: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.7,
    paddingHorizontal: 2,
  },
  card: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    gap: 12,
    cursor: 'pointer',
  },
  cardRowVertical: {
    padding: 14,
    gap: 10,
  },
  rowTitle: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '600',
  },
  rowDesc: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    marginTop: 2,
  },
  divider: {
    height: 1,
    width: '100%',
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    height: 38,
    borderRadius: RADII.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    cursor: 'pointer',
  },
  segmentText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  switchTrack: {
    width: 42,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    padding: 2,
    justifyContent: 'center',
  },
  switchThumb: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  diagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 12,
  },
  diagLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  diagLabel: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '500',
  },
  diagValue: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'right',
  },
  tipBox: {
    padding: 14,
  },
  tipText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    lineHeight: 19,
  },
  backupActions: {
    flexDirection: 'row',
    padding: 14,
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    height: 40,
    borderRadius: RADII.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    cursor: 'pointer',
  },
  actionBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.xs,
    cursor: 'pointer',
  },
  miniBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  apiKeyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  apiKeyInput: {
    height: 40,
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: FONT_MONO,
    fontSize: 16,
    outlineStyle: 'none',
    minWidth: 0,
  },
  testKeyBtn: {
    height: 40,
    paddingHorizontal: 13,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },
  testKeyBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  keyTestFeedback: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    lineHeight: 17,
  },
});
