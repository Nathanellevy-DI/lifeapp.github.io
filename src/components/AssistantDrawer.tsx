import React, { useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Check,
  MessageSquare,
  Send,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import type { DuoLayoutState } from '../hooks/useDuoLayout';
import {
  normalizePhoneForWhatsApp,
  type AppStore,
} from '../store/useAppStore';
import { FONT_MONO, FONT_SANS, RADII } from '../theme/tokens';
import type { AppModuleId } from '../types/models';
import {
  runAssistantCommand,
  type AssistantActionLink,
  type AssistantMessage,
} from '../utils/assistantEngine';

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  store: AppStore;
  layout: DuoLayoutState;
  onNavigateModule: (mod: AppModuleId) => void;
}

const QUICK_PROMPTS = [
  'How much did I spend?',
  'Tips to save money',
  'Spent 45 on coffee',
  'Buy milk x2, eggs',
  'Todo pack gear tomorrow high',
] as const;

export const AssistantDrawer: React.FC<AssistantDrawerProps> = ({
  open,
  onClose,
  store,
  layout,
  onNavigateModule,
}) => {
  const { theme } = useTheme();
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      createdAt: new Date().toISOString(),
      text:
        'Ready. Tell me what you spent, earned, need to buy, or want to get done — I’ll update your app live.\nType "help" for all shortcuts, or ask "tips to save money".',
    },
  ]);

  const scrollRef = useRef<unknown>(null);

  if (!open) return null;

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || busy) return;

    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const result = await runAssistantCommand(trimmed, store, messages);
      const replyMsg: AssistantMessage = {
        id: `a_${Date.now() + 1}`,
        role: 'assistant',
        text: result.text,
        links: result.links,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, replyMsg]);
    } finally {
      setBusy(false);
    }
  };

  const handleActionLink = async (link: AssistantActionLink) => {
    if (link.action === 'navigate') {
      onNavigateModule(link.target as AppModuleId);
      if (!layout.isDualPane) onClose();
      return;
    }
    if (link.action === 'call') {
      const clean = link.target.replace(/[^\d+]/g, '');
      if (clean) void Linking.openURL(`tel:${clean}`);
      return;
    }
    if (link.action === 'whatsapp') {
      const wa = normalizePhoneForWhatsApp(link.target);
      if (wa) void Linking.openURL(`https://wa.me/${wa}`);
      return;
    }
    if (link.action === 'github-issue') {
      void Linking.openURL(link.target);
      return;
    }
    if (link.action === 'copy-feature') {
      try {
        await navigator.clipboard?.writeText(
          `LifeApp update request: ${link.target}`,
        );
        setCopiedFlag(true);
        setTimeout(() => setCopiedFlag(false), 1800);
      } catch {
        // Ignore clipboard errors
      }
    }
  };

  // On unfolded iPhone Duo, dock cleanly on the right half of the center fold beside the rail!
  const rightRailOffset = layout.railEdge === 'right' ? layout.railWidth : 0;
  const dockedRightWidth = layout.isDualPane
    ? Math.max(
        340,
        layout.width - layout.railWidth - layout.leftPaneWidth - layout.hingeGutter,
      )
    : undefined;

  return (
    <View
      style={[
        styles.overlayRoot,
        layout.isDualPane ? styles.overlayDocked : styles.overlayFull,
        layout.isDualPane && rightRailOffset > 0 ? { right: rightRailOffset } : undefined,
      ]}
      pointerEvents="box-none"
    >
      {!layout.isDualPane && (
        <Pressable style={styles.scrim} onPress={onClose} />
      )}

      <View
        nativeID="assistant-drawer"
        style={[
          styles.panel,
          {
            backgroundColor: theme.surface,
            borderLeftColor: theme.borderStrong,
            borderLeftWidth: layout.isDualPane ? 1 : 0,
            width: layout.isDualPane ? dockedRightWidth : '100%',
            paddingTop: 'env(safe-area-inset-top, 0px)',
            paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 8px)',
          },
        ]}
      >
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <View style={styles.headerLeft}>
            <View
              style={[
                styles.headerIcon,
                { backgroundColor: theme.accentSoft },
              ]}
            >
              <MessageSquare
                size={15}
                color={theme.accentText}
                strokeWidth={2}
              />
            </View>
            <View>
              <Text style={[styles.headerTitle, { color: theme.ink }]}>
                LifeApp Assistant
              </Text>
              <Text style={[styles.headerSub, { color: theme.inkMuted }]}>
                {store.settings.geminiApiKey?.trim()
                  ? 'Live commands + Gemini connected'
                  : 'Instant on-device commands'}
              </Text>
            </View>
          </View>

          <Pressable
            nativeID="assistant-close-btn"
            accessibilityRole="button"
            accessibilityLabel="Close Assistant"
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeBtn,
              {
                backgroundColor: theme.surfaceSubtle,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <X size={16} color={theme.inkSecondary} strokeWidth={2} />
          </Pressable>
        </View>

        {/* Quick prompts */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.quickPromptScroll}
          contentContainerStyle={styles.quickPromptRow}
        >
          {QUICK_PROMPTS.map((q) => (
            <Pressable
              key={q}
              onPress={() => void sendPrompt(q)}
              style={({ pressed }) => [
                styles.quickChip,
                {
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text style={[styles.quickChipText, { color: theme.inkSecondary }]}>
                {q}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Messages */}
        <ScrollView
          ref={scrollRef as never}
          style={[styles.messagesScroll, { backgroundColor: theme.bg }]}
          contentContainerStyle={styles.messagesContent}
          keyboardShouldPersistTaps="handled"
        >
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <View
                key={msg.id}
                style={[
                  styles.bubbleWrap,
                  isUser ? styles.bubbleWrapUser : styles.bubbleWrapBot,
                ]}
              >
                <View
                  style={[
                    styles.bubble,
                    isUser
                      ? { backgroundColor: theme.accent }
                      : {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                          borderWidth: 1,
                        },
                  ]}
                >
                  <Text
                    dir="auto"
                    style={[
                      styles.bubbleText,
                      { color: isUser ? theme.accentInk : theme.ink },
                    ]}
                  >
                    {msg.text}
                  </Text>

                  {msg.links && msg.links.length > 0 && (
                    <View style={styles.linksRow}>
                      {msg.links.map((link) => (
                        <Pressable
                          key={`${msg.id}_${link.label}`}
                          accessibilityRole="button"
                          onPress={() => void handleActionLink(link)}
                          style={({ pressed }) => [
                            styles.linkChip,
                            {
                              backgroundColor: theme.accentSoft,
                              opacity: pressed ? 0.75 : 1,
                            },
                          ]}
                        >
                          {link.action === 'copy-feature' && copiedFlag ? (
                            <Check
                              size={12}
                              color={theme.accentText}
                              strokeWidth={2.2}
                            />
                          ) : null}
                          <Text
                            style={[
                              styles.linkChipText,
                              { color: theme.accentText },
                            ]}
                          >
                            {link.action === 'copy-feature' && copiedFlag
                              ? 'Copied!'
                              : link.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            );
          })}
          {busy && (
            <View style={styles.bubbleWrapBot}>
              <View
                style={[
                  styles.bubble,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    borderWidth: 1,
                  },
                ]}
              >
                <Text style={[styles.thinkingText, { color: theme.inkMuted }]}>
                  Thinking...
                </Text>
              </View>
            </View>
          )}
        </ScrollView>

        {/* Composer */}
        <View
          style={[
            styles.composerBar,
            {
              backgroundColor: theme.surface,
              borderTopColor: theme.border,
            },
          ]}
        >
          <TextInput
            nativeID="assistant-chat-input"
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => void sendPrompt(input)}
            placeholder="Spent 45 coffee, buy milk, tips..."
            placeholderTextColor={theme.inkMuted}
            returnKeyType="send"
            dir="auto"
            style={[
              styles.composerInput,
              {
                color: theme.ink,
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.border,
              },
            ]}
          />
          <Pressable
            nativeID="assistant-send-btn"
            accessibilityRole="button"
            accessibilityLabel="Send command"
            onPress={() => void sendPrompt(input)}
            style={({ pressed }) => [
              styles.sendBtn,
              {
                backgroundColor: input.trim()
                  ? theme.accent
                  : theme.surfaceSubtle,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Send
              size={16}
              color={input.trim() ? theme.accentInk : theme.inkMuted}
              strokeWidth={2}
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlayRoot: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 70,
  },
  overlayDocked: {
    alignItems: 'flex-end',
  },
  overlayFull: {
    alignItems: 'stretch',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(14, 16, 15, 0.42)',
  },
  panel: {
    height: '100%',
    zIndex: 71,
    flexDirection: 'column',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    flexShrink: 0,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_SANS,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  quickPromptScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  quickPromptRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  quickChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    cursor: 'pointer',
  },
  quickChipText: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '500',
  },
  messagesScroll: {
    flex: 1,
  },
  messagesContent: {
    padding: 14,
    gap: 10,
  },
  bubbleWrap: {
    width: '100%',
    flexDirection: 'row',
  },
  bubbleWrapUser: {
    justifyContent: 'flex-end',
  },
  bubbleWrapBot: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  bubbleText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    lineHeight: 19.5,
  },
  thinkingText: {
    fontFamily: FONT_MONO,
    fontSize: 12,
  },
  linksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  linkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADII.xs,
    cursor: 'pointer',
  },
  linkChipText: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    borderTopWidth: 1,
    flexShrink: 0,
  },
  composerInput: {
    flex: 1,
    height: 40,
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: FONT_SANS,
    fontSize: 16,
    outlineStyle: 'none',
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
});
