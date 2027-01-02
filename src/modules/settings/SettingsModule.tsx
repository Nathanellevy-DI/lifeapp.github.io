import React, { useEffect, useRef, useState } from 'react';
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
  Volume2,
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
  testGroqConnection,
  testNvidiaConnection,
  testOmniRouteConnection,
  testOpenRouterConnection,
} from '../../utils/assistantEngine';
import {
  getActiveVoiceSummary,
  listAvailableVoices,
  speakText,
  unlockSpeech,
  warmVoices,
  type VoiceOption,
} from '../../utils/voiceEngine';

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
  const [testingNvidia, setTestingNvidia] = useState(false);
  const [nvidiaTestResult, setNvidiaTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testingOmniRoute, setTestingOmniRoute] = useState(false);
  const [omniRouteTestResult, setOmniRouteTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testingKey, setTestingKey] = useState(false);
  const [keyTestResult, setKeyTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testingGroq, setTestingGroq] = useState(false);
  const [groqTestResult, setGroqTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [testingOpenRouter, setTestingOpenRouter] = useState(false);
  const [openRouterTestResult, setOpenRouterTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [voiceOptions, setVoiceOptions] = useState<VoiceOption[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    warmVoices();
    const refresh = () => setVoiceOptions(listAvailableVoices());
    refresh();
    const timer = setTimeout(refresh, 450);
    return () => clearTimeout(timer);
  }, []);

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

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <Pressable
              nativeID="settings-open-on-chat-toggle"
              onPress={() =>
                store.updateSettings({
                  openOnAssistant: !(store.settings.openOnAssistant ?? true),
                })
              }
              style={styles.cardRow}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Open app on AI Chat
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Launch straight into your saved AI Chat when opening LifeApp
                </Text>
              </View>
              <View
                style={[
                  styles.switchTrack,
                  {
                    backgroundColor: (store.settings.openOnAssistant ?? true)
                      ? theme.accent
                      : theme.surfaceSubtle,
                    borderColor: (store.settings.openOnAssistant ?? true)
                      ? theme.accent
                      : theme.borderStrong,
                  },
                ]}
              >
                <View
                  style={[
                    styles.switchThumb,
                    {
                      backgroundColor: (store.settings.openOnAssistant ?? true)
                        ? '#FFFFFF'
                        : theme.inkMuted,
                      transform: [
                        {
                          translateX: (store.settings.openOnAssistant ?? true)
                            ? 16
                            : 0,
                        },
                      ],
                    },
                  ]}
                />
              </View>
            </Pressable>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <Pressable
              nativeID="settings-voice-autospeak-toggle"
              onPress={() =>
                store.updateSettings({
                  voiceAutoSpeak: !(store.settings.voiceAutoSpeak ?? false),
                })
              }
              style={styles.cardRow}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Speak AI replies aloud
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Automatically read assistant responses out loud for hands-free
                  voice chat
                </Text>
              </View>
              <View
                style={[
                  styles.switchTrack,
                  {
                    backgroundColor: (store.settings.voiceAutoSpeak ?? false)
                      ? theme.accent
                      : theme.surfaceSubtle,
                    borderColor: (store.settings.voiceAutoSpeak ?? false)
                      ? theme.accent
                      : theme.borderStrong,
                  },
                ]}
              >
                <View
                  style={[
                    styles.switchThumb,
                    {
                      backgroundColor: (store.settings.voiceAutoSpeak ?? false)
                        ? '#FFFFFF'
                        : theme.inkMuted,
                      transform: [
                        {
                          translateX: (store.settings.voiceAutoSpeak ?? false)
                            ? 16
                            : 0,
                        },
                      ],
                    },
                  ]}
                />
              </View>
            </Pressable>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.cardRowVertical}>
              <Text style={[styles.rowTitle, { color: theme.ink }]}>
                Voice Input Language
              </Text>
              <View style={styles.segmentedRow}>
                {(
                  [
                    { id: 'en-US', label: 'English (US)' },
                    { id: 'he-IL', label: 'עברית (Hebrew)' },
                  ] as const
                ).map((opt) => {
                  const active = (store.settings.voiceLang ?? 'en-US') === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => store.updateSettings({ voiceLang: opt.id })}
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
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            <View style={styles.cardRowVertical}>
              <View style={styles.voicePickerHead}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.rowTitle, { color: theme.ink }]}>
                    Assistant Voice (British Jarvis)
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.rowDesc, { color: theme.inkSecondary }]}
                  >
                    Active: {getActiveVoiceSummary(store.settings.preferredVoiceName)}
                  </Text>
                </View>
                <Pressable
                  nativeID="settings-test-voice-btn"
                  accessibilityRole="button"
                  onPress={() => {
                    unlockSpeech();
                    speakText(
                      'Good evening. All systems are online and ready whenever you need me.',
                      'en-US',
                      undefined,
                      store.settings.preferredVoiceName,
                    );
                  }}
                  style={({ pressed }) => [
                    styles.miniBtn,
                    {
                      backgroundColor: theme.accentSoft,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Volume2 size={13} color={theme.accentText} strokeWidth={2} />
                  <Text style={[styles.miniBtnText, { color: theme.accentText }]}>
                    Test Voice
                  </Text>
                </Pressable>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.voiceChipsScroll}
                contentContainerStyle={styles.voiceChipsRow}
              >
                <Pressable
                  onPress={() => {
                    store.updateSettings({ preferredVoiceName: '' });
                    unlockSpeech();
                    speakText(
                      'Right away. British assistant voice selected.',
                      'en-US',
                      undefined,
                      '',
                    );
                  }}
                  style={[
                    styles.voiceChip,
                    {
                      backgroundColor: !store.settings.preferredVoiceName
                        ? theme.accent
                        : theme.surfaceSubtle,
                      borderColor: !store.settings.preferredVoiceName
                        ? theme.accent
                        : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.voiceChipText,
                      {
                        color: !store.settings.preferredVoiceName
                          ? theme.accentInk
                          : theme.inkSecondary,
                      },
                    ]}
                  >
                    Auto · British Jarvis
                  </Text>
                </Pressable>

                {voiceOptions
                  .filter((v) => v.lang.toLowerCase().startsWith('en'))
                  .map((v) => {
                    const active = store.settings.preferredVoiceName === v.name;
                    return (
                      <Pressable
                        key={`${v.name}_${v.lang}`}
                        onPress={() => {
                          store.updateSettings({ preferredVoiceName: v.name });
                          unlockSpeech();
                          speakText(
                            'Right away. Ready whenever you are.',
                            'en-US',
                            undefined,
                            v.name,
                          );
                        }}
                        style={[
                          styles.voiceChip,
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
                            styles.voiceChipText,
                            {
                              color: active
                                ? theme.accentInk
                                : theme.inkSecondary,
                            },
                          ]}
                        >
                          {v.name} ({v.lang})
                        </Text>
                      </Pressable>
                    );
                  })}
              </ScrollView>

              <Text style={[styles.rowDesc, { color: theme.inkMuted }]}>
                For the smoothest natural Jarvis voice on iPhone, download Daniel
                (Enhanced) or Jamie (Premium) in iPhone Settings → Accessibility →
                Spoken Content → Voices → English (UK).
              </Text>
            </View>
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

            {/* NVIDIA NIM (Nemotron 3.5 Super VL + Bolt E4B) */}
            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  NVIDIA NIM (Nemotron 3.5 Super VL Vision + Bolt E4B)
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Free developer key at build.nvidia.com. Note: NVIDIA’s direct
                  API blocks Safari CORS — paste your free Cloudflare Worker
                  proxy URL (docs/nvidia-cors-worker.js) below, or route via
                  OpenRouter’s nemotron-3.5-super-vl:free.
                </Text>
              </View>
              <View style={styles.apiKeyRow}>
                <TextInput
                  nativeID="settings-nvidia-key-input"
                  value={store.settings.nvidiaApiKey ?? ''}
                  onChangeText={(val) => {
                    store.updateSettings({ nvidiaApiKey: val.trim() });
                    setNvidiaTestResult(null);
                  }}
                  placeholder="nvapi-... (NVIDIA_API_KEY)"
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
                  nativeID="settings-test-nvidia-btn"
                  accessibilityRole="button"
                  disabled={testingNvidia}
                  onPress={async () => {
                    setTestingNvidia(true);
                    setNvidiaTestResult(null);
                    const res = await testNvidiaConnection(
                      store.settings.nvidiaApiKey ?? '',
                      store.settings.nvidiaBaseUrl ?? '',
                    );
                    setNvidiaTestResult({ ok: res.ok, message: res.message });
                    setTestingNvidia(false);
                  }}
                  style={({ pressed }) => [
                    styles.testKeyBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed || testingNvidia ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.testKeyBtnText, { color: theme.accentInk }]}>
                    {testingNvidia ? 'Testing...' : 'Test Key'}
                  </Text>
                </Pressable>
              </View>
              <TextInput
                nativeID="settings-nvidia-url-input"
                value={
                  store.settings.nvidiaBaseUrl ??
                  'https://integrate.api.nvidia.com/v1'
                }
                onChangeText={(val) => {
                  store.updateSettings({ nvidiaBaseUrl: val.trim() });
                  setNvidiaTestResult(null);
                }}
                placeholder="https://integrate.api.nvidia.com/v1 (or Worker proxy URL)"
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
              <Pressable
                nativeID="settings-nvidia-thinking-toggle"
                onPress={() =>
                  store.updateSettings({
                    nvidiaEnableThinking: !(
                      store.settings.nvidiaEnableThinking ?? true
                    ),
                  })
                }
                style={[styles.cardRow, { padding: 0, paddingTop: 2 }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: theme.ink }]}>
                    Enable Thinking Mode
                  </Text>
                  <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                    Sends chat_template_kwargs.enable_thinking &amp; shows
                    collapsible reasoning_content
                  </Text>
                </View>
                <View
                  style={[
                    styles.switchTrack,
                    {
                      backgroundColor:
                        (store.settings.nvidiaEnableThinking ?? true)
                          ? theme.accent
                          : theme.surfaceSubtle,
                      borderColor:
                        (store.settings.nvidiaEnableThinking ?? true)
                          ? theme.accent
                          : theme.borderStrong,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.switchThumb,
                      {
                        backgroundColor:
                          (store.settings.nvidiaEnableThinking ?? true)
                            ? '#FFFFFF'
                            : theme.inkMuted,
                        transform: [
                          {
                            translateX:
                              (store.settings.nvidiaEnableThinking ?? true)
                                ? 16
                                : 0,
                          },
                        ],
                      },
                    ]}
                  />
                </View>
              </Pressable>
              {nvidiaTestResult && (
                <Text
                  style={[
                    styles.keyTestFeedback,
                    {
                      color: nvidiaTestResult.ok
                        ? theme.accentText
                        : theme.danger,
                    },
                  ]}
                >
                  {nvidiaTestResult.message}
                </Text>
              )}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            {/* OmniRoute Gateway */}
            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  OmniRoute Gateway (Auto-Router &amp; Live Model Sync)
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Connect your self-hosted cheaper-inference/OmniRoute instance
                  (e.g. via HTTPS tunnel or localhost:20128/v1) to unlock auto,
                  auto/cheap, auto/smart, and sync all live models into your
                  Agent Crew.
                </Text>
              </View>
              <TextInput
                nativeID="settings-omniroute-url-input"
                value={store.settings.omniRouteBaseUrl ?? ''}
                onChangeText={(val) => {
                  store.updateSettings({ omniRouteBaseUrl: val.trim() });
                  setOmniRouteTestResult(null);
                }}
                placeholder="https://omniroute.yourdomain.com/v1"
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
              <View style={styles.apiKeyRow}>
                <TextInput
                  nativeID="settings-omniroute-key-input"
                  value={store.settings.omniRouteApiKey ?? ''}
                  onChangeText={(val) => {
                    store.updateSettings({ omniRouteApiKey: val.trim() });
                    setOmniRouteTestResult(null);
                  }}
                  placeholder="OmniRoute API key (Dashboard → API Keys)"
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
                  nativeID="settings-test-omniroute-btn"
                  accessibilityRole="button"
                  disabled={testingOmniRoute}
                  onPress={async () => {
                    setTestingOmniRoute(true);
                    setOmniRouteTestResult(null);
                    const res = await testOmniRouteConnection(
                      store.settings.omniRouteBaseUrl ?? '',
                      store.settings.omniRouteApiKey ?? '',
                    );
                    if (res.ok && res.models.length > 0) {
                      store.updateSettings({
                        omniRouteSyncedModels: res.models,
                      });
                    }
                    setOmniRouteTestResult({
                      ok: res.ok,
                      message: res.message,
                    });
                    setTestingOmniRoute(false);
                  }}
                  style={({ pressed }) => [
                    styles.testKeyBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed || testingOmniRoute ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.testKeyBtnText, { color: theme.accentInk }]}>
                    {testingOmniRoute ? 'Syncing...' : 'Test & Sync'}
                  </Text>
                </Pressable>
              </View>
              {(omniRouteTestResult ||
                (store.settings.omniRouteSyncedModels?.length ?? 0) > 0) && (
                <Text
                  style={[
                    styles.keyTestFeedback,
                    {
                      color: omniRouteTestResult
                        ? omniRouteTestResult.ok
                          ? theme.accentText
                          : theme.danger
                        : theme.accentText,
                    },
                  ]}
                >
                  {omniRouteTestResult
                    ? omniRouteTestResult.message
                    : `${store.settings.omniRouteSyncedModels.length} live OmniRoute models cached in Agent Trainer`}
                </Text>
              )}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            {/* Google Gemini */}
            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Google Gemini API Key (Free Tier)
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Powers Gemini 3.8 Flash, 3.6 Flash, 3.5 Flash-Lite, and Helium
                  agents directly from your device.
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

            {/* Groq Free Tier */}
            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Groq API Key (Free Daily Tier · Ultra-Fast)
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Free recurring daily quota at console.groq.com/keys (no card)
                  for GPT-OSS 120B, Qwen 3.8 27B, and GPT-OSS 20B directly in
                  Safari.
                </Text>
              </View>
              <View style={styles.apiKeyRow}>
                <TextInput
                  nativeID="settings-groq-key-input"
                  value={store.settings.groqApiKey ?? ''}
                  onChangeText={(val) => {
                    store.updateSettings({ groqApiKey: val.trim() });
                    setGroqTestResult(null);
                  }}
                  placeholder="gsk_... (optional)"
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
                  nativeID="settings-test-groq-btn"
                  accessibilityRole="button"
                  disabled={testingGroq}
                  onPress={async () => {
                    setTestingGroq(true);
                    setGroqTestResult(null);
                    const res = await testGroqConnection(
                      store.settings.groqApiKey ?? '',
                    );
                    setGroqTestResult({ ok: res.ok, message: res.message });
                    setTestingGroq(false);
                  }}
                  style={({ pressed }) => [
                    styles.testKeyBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed || testingGroq ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.testKeyBtnText, { color: theme.accentInk }]}>
                    {testingGroq ? 'Testing...' : 'Test Key'}
                  </Text>
                </Pressable>
              </View>
              {groqTestResult && (
                <Text
                  style={[
                    styles.keyTestFeedback,
                    {
                      color: groqTestResult.ok ? theme.accentText : theme.danger,
                    },
                  ]}
                >
                  {groqTestResult.message}
                </Text>
              )}
            </View>

            <View style={[styles.divider, { backgroundColor: theme.border }]} />

            {/* OpenRouter */}
            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  OpenRouter API Key (Free Catalog &amp; Kimi K2.5 / K3)
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Free key at openrouter.ai/keys (no card needed for :free) to
                  run Gemma 4 31B, Nemotron 3 Ultra 550B, Nemotron 3.5, ERNIE
                  5.5, Flint, and Kimi K2.5 / K3.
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

            {/* Custom OpenAI-Compatible Endpoint */}
            <View style={styles.cardRowVertical}>
              <View>
                <Text style={[styles.rowTitle, { color: theme.ink }]}>
                  Custom OpenAI-Compatible Endpoint (Optional)
                </Text>
                <Text style={[styles.rowDesc, { color: theme.inkSecondary }]}>
                  Quick-fill any OmniRoute-audited provider (NVIDIA NIM for free
                  Kimi K3.1 Pro, SambaNova, Kilo Gateway) or your own server.
                </Text>
              </View>
              <View style={styles.segmentedRow}>
                {(
                  [
                    {
                      label: 'NVIDIA NIM',
                      url: 'https://integrate.api.nvidia.com/v1',
                    },
                    {
                      label: 'SambaNova',
                      url: 'https://api.sambanova.ai/v1',
                    },
                    {
                      label: 'Kilo Free',
                      url: 'https://api.kilo.ai/api/gateway',
                    },
                  ] as const
                ).map((preset) => {
                  const active =
                    (store.settings.customApiBaseUrl ?? '') === preset.url;
                  return (
                    <Pressable
                      key={preset.label}
                      onPress={() =>
                        store.updateSettings({ customApiBaseUrl: preset.url })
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
                          },
                        ]}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                nativeID="settings-custom-url-input"
                value={store.settings.customApiBaseUrl ?? ''}
                onChangeText={(val) =>
                  store.updateSettings({ customApiBaseUrl: val.trim() })
                }
                placeholder="https://integrate.api.nvidia.com/v1"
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
  voicePickerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  voiceChipsScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  voiceChipsRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  voiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  voiceChipText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
});
