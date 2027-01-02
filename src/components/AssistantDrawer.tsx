import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Gauge,
  ImagePlus,
  MessageSquare,
  Mic,
  MicOff,
  Pencil,
  PhoneCall,
  PhoneOff,
  Play,
  Plus,
  RefreshCw,
  Send,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import type { DuoLayoutState } from '../hooks/useDuoLayout';
import {
  normalizePhoneForWhatsApp,
  type AppStore,
} from '../store/useAppStore';
import { FONT_MONO, FONT_SANS, RADII } from '../theme/tokens';
import {
  MODEL_PRESETS,
  getModelWindowSpec,
  type AIProviderId,
  type AgentProfile,
  type AgentToolScope,
  type AppModuleId,
  type ModelPreset,
} from '../types/models';
import {
  estimateThreadContextTokens,
  resolveAutoTarget,
  runAgentMission,
  runAssistantCommand,
  type AssistantActionLink,
  type AssistantMessage,
} from '../utils/assistantEngine';
import {
  createStreamingSpeaker,
  getActiveVoiceSummary,
  listAvailableVoices,
  speakText,
  startVoiceRecognition,
  stopSpeaking,
  unlockSpeech,
  warmVoices,
  type StreamingSpeaker,
  type VoiceSession,
} from '../utils/voiceEngine';

function formatCompactTokens(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (n >= 1_000) {
    const k = n / 1_000;
    return `${k >= 100 || k % 1 === 0 ? Math.round(k) : k.toFixed(1)}K`;
  }
  return String(Math.max(0, Math.round(n)));
}

function formatCallDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function compressImageFile(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.onload = () => {
      const src = String(reader.result ?? '');
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  store: AppStore;
  layout: DuoLayoutState;
  onNavigateModule: (mod: AppModuleId) => void;
}

type DrawerTab = 'chat' | 'crew' | 'dispatch' | 'usage';
type LiveCallPhase = 'listening' | 'thinking' | 'speaking' | 'paused';

interface LiveCallEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  agentName?: string;
}

interface DispatchCardState {
  agentId: string;
  agentName: string;
  modelId: string;
  status: 'running' | 'done' | 'error';
  text: string;
  usedModel?: string;
  elapsedMs?: number;
  actionsApplied?: number;
  links?: AssistantActionLink[];
}

const QUICK_PROMPTS = [
  'How much did I spend?',
  'Tips to save money',
  'Spent 45 on coffee',
  'Buy milk x2, eggs',
  'Todo pack gear tomorrow high',
] as const;

const ALL_SCOPES: ReadonlyArray<{ id: AgentToolScope; label: string }> = [
  { id: 'finance', label: 'Money' },
  { id: 'shopping', label: 'Shop' },
  { id: 'todos', label: 'To-Do' },
  { id: 'crm', label: 'CRM' },
];

const PROVIDER_LABELS: Record<AIProviderId, string> = {
  nvidia: 'NVIDIA NIM',
  omniroute: 'OmniRoute',
  gemini: 'Gemini',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  custom: 'Custom',
};

export const AssistantDrawer: React.FC<AssistantDrawerProps> = ({
  open,
  onClose,
  store,
  layout,
  onNavigateModule,
}) => {
  const { theme } = useTheme();
  const [tab, setTab] = useState<DrawerTab>('chat');
  const [usageFilter, setUsageFilter] = useState<'active' | 'all'>('active');

  // --- Chat tab state ---
  const [selectedAgentId, setSelectedAgentId] = useState<string>('auto');
  const [input, setInput] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [streamingDraft, setStreamingDraft] = useState<{
    content: string;
    reasoning: string;
  } | null>(null);
  const [expandedReasoning, setExpandedReasoning] = useState<
    Record<string, boolean>
  >({});
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  // --- Live Real-Time Voice Call state ---
  const [liveCallOpen, setLiveCallOpen] = useState(false);
  const [livePhase, setLivePhase] = useState<LiveCallPhase>('paused');
  const [liveMuted, setLiveMuted] = useState(false);
  const [liveUserCaption, setLiveUserCaption] = useState('');
  const [liveAiCaption, setLiveAiCaption] = useState('');
  const [liveCallLog, setLiveCallLog] = useState<LiveCallEntry[]>([]);
  const [liveLinks, setLiveLinks] = useState<AssistantActionLink[]>([]);
  const [liveTurnCount, setLiveTurnCount] = useState(0);
  const [liveCallSeconds, setLiveCallSeconds] = useState(0);
  const [waveTick, setWaveTick] = useState(0);
  const [liveNeedsTapPrompt, setLiveNeedsTapPrompt] = useState(false);

  // --- Crew Trainer state ---
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [creatingAgent, setCreatingAgent] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftRole, setDraftRole] = useState('');
  const [draftProvider, setDraftProvider] = useState<AIProviderId>('openrouter');
  const [draftModelId, setDraftModelId] = useState('openrouter/free');
  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftScopes, setDraftScopes] = useState<AgentToolScope[]>([
    'finance',
    'todos',
  ]);
  const [newRuleText, setNewRuleText] = useState('');

  // --- Parallel Dispatch state ---
  const [dispatchMission, setDispatchMission] = useState('');
  const [armedAgentIds, setArmedAgentIds] = useState<string[]>(() =>
    store.agents.slice(0, 3).map((a) => a.id),
  );
  const [dispatching, setDispatching] = useState(false);
  const [dispatchResults, setDispatchResults] = useState<DispatchCardState[]>([]);

  const scrollRef = useRef<{ scrollToEnd?: (opts?: { animated?: boolean }) => void } | null>(null);
  const liveCaptionsScrollRef = useRef<{ scrollToEnd?: (opts?: { animated?: boolean }) => void } | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const voiceSessionRef = useRef<VoiceSession | null>(null);
  const streamingSpeakerRef = useRef<StreamingSpeaker | null>(null);
  const liveCallActiveRef = useRef(false);
  const liveMutedRef = useRef(false);
  const liveResumeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeChatAgent = useMemo(
    () => store.agents.find((a) => a.id === selectedAgentId) ?? null,
    [store.agents, selectedAgentId],
  );

  const editingAgent = useMemo(
    () => store.agents.find((a) => a.id === editingAgentId) ?? null,
    [store.agents, editingAgentId],
  );

  const savedThread = useMemo(
    () => store.chatThreads[selectedAgentId] ?? [],
    [store.chatThreads, selectedAgentId],
  );

  const latestThreadRef = useRef<AssistantMessage[]>(savedThread);
  useEffect(() => {
    latestThreadRef.current = savedThread;
  }, [savedThread]);

  const activeTarget = useMemo(() => {
    if (activeChatAgent) {
      return {
        provider: activeChatAgent.provider,
        modelId: activeChatAgent.modelId,
      };
    }
    return resolveAutoTarget(store);
  }, [
    activeChatAgent,
    store.settings.omniRouteBaseUrl,
    store.settings.geminiApiKey,
    store.settings.groqApiKey,
    store.settings.openRouterApiKey,
    store.settings.nvidiaApiKey,
  ]);

  const activeModelSpec = useMemo(
    () => getModelWindowSpec(activeTarget.modelId, activeTarget.provider),
    [activeTarget.modelId, activeTarget.provider],
  );

  const activeThreadTokens = useMemo(
    () =>
      estimateThreadContextTokens(
        store,
        activeChatAgent,
        savedThread,
        input,
      ),
    [store, activeChatAgent, savedThread, input],
  );

  const messages: AssistantMessage[] = useMemo(() => {
    if (savedThread.length > 0) return savedThread;
    return [
      {
        id: 'welcome',
        role: 'assistant',
        createdAt: new Date().toISOString(),
        agentName: activeChatAgent?.name,
        text: activeChatAgent
          ? `${activeChatAgent.name} (${activeChatAgent.role}) is ready. Tap Talk for a live back-and-forth voice call, type below, or attach a photo — every message saves automatically.`
          : 'Ready. Tap Talk above for a live real-time voice conversation, type naturally, or attach a receipt/photo. Everything saves automatically on your device.',
      },
    ];
  }, [savedThread, activeChatAgent]);

  // Pre-warm iOS Safari speech voices on mount
  useEffect(() => {
    warmVoices();
  }, []);

  // Live Call duration timer (ticks every 1s while call is active)
  useEffect(() => {
    if (!liveCallOpen) {
      setLiveCallSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setLiveCallSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [liveCallOpen]);

  // Lightweight acoustic waveform tick when listening or speaking
  useEffect(() => {
    if (!liveCallOpen || (livePhase !== 'listening' && livePhase !== 'speaking')) {
      return;
    }
    const wave = setInterval(() => {
      setWaveTick((t) => (t + 1) % 1000);
    }, 140);
    return () => clearInterval(wave);
  }, [liveCallOpen, livePhase]);

  // Auto-scroll live call rolling transcript
  useEffect(() => {
    if (!liveCallOpen) return;
    const t = setTimeout(() => {
      liveCaptionsScrollRef.current?.scrollToEnd?.({ animated: true });
    }, 50);
    return () => clearTimeout(t);
  }, [liveCallOpen, liveCallLog.length, liveUserCaption, liveAiCaption]);

  const stopAllAudioAndMic = () => {
    if (liveResumeTimerRef.current) {
      clearTimeout(liveResumeTimerRef.current);
      liveResumeTimerRef.current = null;
    }
    voiceSessionRef.current?.abort();
    voiceSessionRef.current = null;
    streamingSpeakerRef.current?.stop();
    streamingSpeakerRef.current = null;
    setListening(false);
    stopSpeaking();
    setSpeakingMsgId(null);
  };

  // Stop any active mic, live call, or speech output when closing drawer
  useEffect(() => {
    if (!open) {
      liveCallActiveRef.current = false;
      setLiveCallOpen(false);
      setLivePhase('paused');
      stopAllAudioAndMic();
    }
  }, [open]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      liveCallActiveRef.current = false;
      stopAllAudioAndMic();
    };
  }, []);

  // Auto-scroll to newest message
  useEffect(() => {
    if (!open || tab !== 'chat' || liveCallOpen) return;
    const t = setTimeout(() => {
      scrollRef.current?.scrollToEnd?.({ animated: true });
    }, 60);
    return () => clearTimeout(t);
  }, [open, tab, liveCallOpen, savedThread.length, busy, streamingDraft?.content]);

  if (!open) return null;

  const voiceLang = store.settings.voiceLang ?? 'en-US';
  const voiceAutoSpeak = store.settings.voiceAutoSpeak ?? false;
  const preferredVoiceName = store.settings.preferredVoiceName ?? '';
  const todayKey = getTodayDateKey();

  const connectedProviders: string[] = [];
  if (store.settings.nvidiaApiKey?.trim()) connectedProviders.push('NVIDIA');
  if (store.settings.omniRouteBaseUrl?.trim()) connectedProviders.push('OmniRoute');
  if (store.settings.geminiApiKey?.trim()) connectedProviders.push('Gemini');
  if (store.settings.groqApiKey?.trim()) connectedProviders.push('Groq');
  if (store.settings.openRouterApiKey?.trim()) connectedProviders.push('OpenRouter');
  if (store.settings.customApiBaseUrl?.trim()) connectedProviders.push('Custom');

  // --- Chat Handlers ---
  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setPendingImage(dataUrl);
    } catch {
      // Ignore unreadable image
    }
  };

  const handleToggleSpeakMessage = (msgId: string, text: string) => {
    if (speakingMsgId === msgId) {
      stopSpeaking();
      setSpeakingMsgId(null);
      return;
    }
    setSpeakingMsgId(msgId);
    const ok = speakText(
      text,
      voiceLang,
      () => {
        setSpeakingMsgId((cur) => (cur === msgId ? null : cur));
      },
      preferredVoiceName,
    );
    if (!ok) setSpeakingMsgId(null);
  };

  const sendPrompt = async (promptText: string, forceSpeak = false) => {
    const trimmed = promptText.trim();
    const attachedImage = pendingImage;
    if ((!trimmed && !attachedImage) || busy) return;

    const shouldSpeak = forceSpeak || voiceAutoSpeak;
    let streamSpeaker: StreamingSpeaker | null = null;
    if (shouldSpeak) {
      unlockSpeech();
      streamingSpeakerRef.current?.stop();
      streamSpeaker = createStreamingSpeaker(voiceLang, {
        preferredVoiceName,
        onDone: () => setSpeakingMsgId(null),
      });
      streamingSpeakerRef.current = streamSpeaker;
    }

    const threadId = selectedAgentId;
    const historySnapshot = latestThreadRef.current;

    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed || 'Analyze this image.',
      imageUrl: attachedImage ?? undefined,
      createdAt: new Date().toISOString(),
    };
    latestThreadRef.current = [...historySnapshot, userMsg];
    store.appendChatMessage(threadId, userMsg);
    setInput('');
    setPendingImage(null);
    setVoiceError(null);
    setBusy(true);
    setStreamingDraft(null);

    try {
      const result = await runAssistantCommand(
        trimmed,
        store,
        historySnapshot,
        activeChatAgent,
        {
          imageUrl: attachedImage ?? undefined,
          voiceMode: shouldSpeak && !attachedImage,
          onStream: (chunk) => {
            setStreamingDraft(chunk);
            if (streamSpeaker && chunk.content) {
              streamSpeaker.pushText(chunk.content);
            }
          },
        },
      );
      const replyId = `a_${Date.now() + 1}`;
      const replyMsg: AssistantMessage = {
        id: replyId,
        role: 'assistant',
        text: result.text,
        reasoning: result.reasoning,
        agentName: result.agentName,
        modelLabel: result.modelLabel,
        links: result.links,
        createdAt: new Date().toISOString(),
      };
      latestThreadRef.current = [...latestThreadRef.current, replyMsg];
      store.appendChatMessage(threadId, replyMsg);

      if (streamSpeaker && result.text) {
        setSpeakingMsgId(replyId);
        streamSpeaker.finish(result.text);
      }
    } finally {
      setStreamingDraft(null);
      setBusy(false);
    }
  };

  // --- Real-Time Live Voice Call Loop ---
  const startLiveListening = (isAutoResume = false) => {
    if (!liveCallActiveRef.current || liveMutedRef.current) {
      setLivePhase('paused');
      return;
    }
    if (liveResumeTimerRef.current) {
      clearTimeout(liveResumeTimerRef.current);
      liveResumeTimerRef.current = null;
    }
    streamingSpeakerRef.current?.stop();
    streamingSpeakerRef.current = null;
    stopSpeaking();
    setVoiceError(null);
    setLiveNeedsTapPrompt(false);
    setLiveUserCaption('');
    setLivePhase('listening');

    const session = startVoiceRecognition({
      lang: voiceLang,
      silenceMs: 1950,
      onInterim: (transcript) => {
        setLiveUserCaption(transcript);
      },
      onFinal: (transcript) => {
        voiceSessionRef.current = null;
        setListening(false);
        if (!liveCallActiveRef.current) return;
        void runLiveVoiceTurn(transcript);
      },
      onNoSpeech: (instantStop) => {
        voiceSessionRef.current = null;
        setListening(false);
        if (liveCallActiveRef.current) {
          setLivePhase('paused');
          if (isAutoResume || instantStop) {
            setLiveNeedsTapPrompt(true);
          }
        }
      },
      onError: (errMsg, isAutoBlocked) => {
        voiceSessionRef.current = null;
        setListening(false);
        if (liveCallActiveRef.current) {
          setLivePhase('paused');
          if (isAutoResume && isAutoBlocked) {
            // iOS Safari requires a gentle tap to reopen the mic after audio playback — no red error!
            setLiveNeedsTapPrompt(true);
            setVoiceError(null);
          } else {
            setVoiceError(errMsg);
          }
        }
      },
      onEnd: () => {
        setListening(false);
      },
    });

    if (session) {
      voiceSessionRef.current = session;
      setListening(true);
    } else {
      setLivePhase('paused');
      if (isAutoResume) {
        setLiveNeedsTapPrompt(true);
        setVoiceError(null);
      }
    }
  };

  const runLiveVoiceTurn = async (spokenText: string) => {
    const trimmed = spokenText.trim();
    if (!trimmed || !liveCallActiveRef.current) return;

    const threadId = selectedAgentId;
    const historySnapshot = latestThreadRef.current;

    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    latestThreadRef.current = [...historySnapshot, userMsg];
    store.appendChatMessage(threadId, userMsg);

    setLiveCallLog((prev) => [
      ...prev.slice(-10),
      { id: userMsg.id, role: 'user', text: trimmed },
    ]);
    setLiveUserCaption('');
    setLiveAiCaption('');
    setLiveLinks([]);
    setLiveNeedsTapPrompt(false);
    setLivePhase('thinking');
    setBusy(true);

    let finishedTurn = false;
    const scheduleAutoListen = () => {
      if (finishedTurn) return;
      finishedTurn = true;
      if (!liveCallActiveRef.current || liveMutedRef.current) {
        setLivePhase('paused');
        return;
      }
      // Give iOS Safari AVAudioSession 450ms to hand audio cleanly from speaker back to mic
      liveResumeTimerRef.current = setTimeout(() => {
        if (liveCallActiveRef.current && !liveMutedRef.current) {
          startLiveListening(true);
        }
      }, 450);
    };

    const speaker = createStreamingSpeaker(voiceLang, {
      preferredVoiceName,
      onFirstSpeak: () => {
        if (liveCallActiveRef.current) {
          setLivePhase('speaking');
        }
      },
      onDone: () => {
        scheduleAutoListen();
      },
    });
    streamingSpeakerRef.current = speaker;

    try {
      const result = await runAssistantCommand(
        trimmed,
        store,
        historySnapshot,
        activeChatAgent,
        {
          voiceMode: true,
          onStream: (chunk) => {
            if (!liveCallActiveRef.current) return;
            if (chunk.content) {
              setLiveAiCaption(chunk.content);
              speaker.pushText(chunk.content);
            }
          },
        },
      );

      if (!liveCallActiveRef.current) {
        speaker.stop();
        return;
      }

      const replyId = `a_${Date.now() + 1}`;
      const replyMsg: AssistantMessage = {
        id: replyId,
        role: 'assistant',
        text: result.text,
        reasoning: result.reasoning,
        agentName: result.agentName,
        modelLabel: result.modelLabel,
        links: result.links,
        createdAt: new Date().toISOString(),
      };
      latestThreadRef.current = [...latestThreadRef.current, replyMsg];
      store.appendChatMessage(threadId, replyMsg);

      setLiveCallLog((prev) => [
        ...prev.slice(-10),
        {
          id: replyId,
          role: 'assistant',
          text: result.text,
          agentName: result.agentName ?? activeChatAgent?.name ?? 'Assistant',
        },
      ]);
      setLiveAiCaption('');
      setLiveLinks(result.links ?? []);
      setLiveTurnCount((n) => n + 1);
      setLivePhase('speaking');
      speaker.finish(result.text);
    } finally {
      setBusy(false);
    }
  };

  const handleStartLiveCall = () => {
    unlockSpeech();
    stopAllAudioAndMic();
    liveCallActiveRef.current = true;
    liveMutedRef.current = false;
    setLiveMuted(false);
    setLiveCallOpen(true);
    setLiveTurnCount(0);
    setLiveCallSeconds(0);
    setLiveNeedsTapPrompt(false);
    setLiveUserCaption('');
    setLiveAiCaption('');
    setLiveCallLog([
      {
        id: `intro_${Date.now()}`,
        role: 'assistant',
        agentName: activeChatAgent ? activeChatAgent.name : 'Assistant',
        text: activeChatAgent
          ? `Good to hear from you. ${activeChatAgent.name} is on the line — go ahead whenever you’re ready.`
          : 'All systems online. Go ahead — talk naturally and I’ll respond right away.',
      },
    ]);
    setLiveLinks([]);
    setVoiceError(null);
    startLiveListening(false);
  };

  const handleEndLiveCall = () => {
    liveCallActiveRef.current = false;
    liveMutedRef.current = false;
    setLiveMuted(false);
    setLiveCallOpen(false);
    setLivePhase('paused');
    setLiveNeedsTapPrompt(false);
    stopAllAudioAndMic();
  };

  const handleLivePrimaryAction = () => {
    if (livePhase === 'speaking') {
      // Barge-in / interrupt AI mid-sentence and immediately listen!
      streamingSpeakerRef.current?.stop();
      streamingSpeakerRef.current = null;
      stopSpeaking();
      liveMutedRef.current = false;
      setLiveMuted(false);
      startLiveListening(false);
      return;
    }
    if (livePhase === 'listening') {
      // Force end-of-turn immediately and send
      voiceSessionRef.current?.stop();
      return;
    }
    if (livePhase === 'paused') {
      unlockSpeech();
      liveMutedRef.current = false;
      setLiveMuted(false);
      startLiveListening(false);
    }
  };

  const handleToggleLiveMute = () => {
    const next = !liveMuted;
    liveMutedRef.current = next;
    setLiveMuted(next);
    if (next) {
      if (liveResumeTimerRef.current) {
        clearTimeout(liveResumeTimerRef.current);
        liveResumeTimerRef.current = null;
      }
      voiceSessionRef.current?.abort();
      voiceSessionRef.current = null;
      setListening(false);
      if (livePhase === 'listening') {
        setLivePhase('paused');
      }
    } else if (livePhase === 'paused') {
      unlockSpeech();
      startLiveListening(false);
    }
  };

  const handleCycleLiveAgent = () => {
    const ids = ['auto', ...store.agents.map((a) => a.id)];
    const curIdx = ids.indexOf(selectedAgentId);
    const nextId = ids[(curIdx + 1) % ids.length] ?? 'auto';
    setSelectedAgentId(nextId);
  };

  const handleCycleBritishVoice = () => {
    const options = listAvailableVoices().filter((v) =>
      v.lang.toLowerCase().startsWith('en'),
    );
    const names = ['', ...options.map((v) => v.name)];
    const curIdx = names.indexOf(preferredVoiceName);
    const nextName = names[(curIdx + 1) % names.length] ?? '';
    store.updateSettings({ preferredVoiceName: nextName });
    if (livePhase === 'paused' || !liveCallOpen) {
      unlockSpeech();
      speakText(
        'Right away. Ready whenever you are.',
        'en-US',
        undefined,
        nextName,
      );
    }
  };

  const handleToggleVoiceInput = () => {
    if (listening) {
      voiceSessionRef.current?.stop();
      voiceSessionRef.current = null;
      setListening(false);
      return;
    }

    setVoiceError(null);
    stopSpeaking();
    setSpeakingMsgId(null);
    if (voiceAutoSpeak) {
      unlockSpeech();
    }

    const session = startVoiceRecognition({
      lang: voiceLang,
      onInterim: (transcript) => setInput(transcript),
      onFinal: (transcript) => {
        setListening(false);
        voiceSessionRef.current = null;
        void sendPrompt(transcript, voiceAutoSpeak);
      },
      onError: (errMsg) => {
        setVoiceError(errMsg);
        setListening(false);
        voiceSessionRef.current = null;
      },
      onEnd: () => {
        setListening(false);
        voiceSessionRef.current = null;
      },
    });

    if (session) {
      voiceSessionRef.current = session;
      setListening(true);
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

  // --- Crew Trainer Handlers ---
  const openEditAgent = (agent: AgentProfile) => {
    setCreatingAgent(false);
    setEditingAgentId(agent.id);
    setDraftName(agent.name);
    setDraftRole(agent.role);
    setDraftProvider(agent.provider);
    setDraftModelId(agent.modelId);
    setDraftPrompt(agent.systemPrompt);
    setDraftScopes([...agent.scopes]);
    setNewRuleText('');
  };

  const openCreateAgent = () => {
    setEditingAgentId(null);
    setCreatingAgent(true);
    setDraftName('');
    setDraftRole('');
    const nextProvider: AIProviderId = store.settings.nvidiaApiKey?.trim()
      ? 'nvidia'
      : store.settings.omniRouteBaseUrl?.trim()
        ? 'omniroute'
        : store.settings.groqApiKey?.trim()
          ? 'groq'
          : store.settings.openRouterApiKey?.trim()
            ? 'openrouter'
            : 'gemini';
    const nextModel =
      nextProvider === 'nvidia'
        ? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
        : nextProvider === 'omniroute'
          ? 'auto/cheap'
          : nextProvider === 'groq'
            ? 'openai/gpt-oss-120b'
            : nextProvider === 'openrouter'
              ? 'nvidia/nemotron-3.5-super-vl:free'
              : 'gemini-3.8-flash';
    setDraftProvider(nextProvider);
    setDraftModelId(nextModel);
    setDraftPrompt(
      'You are a focused specialist assistant. Keep advice concise, concrete, and tailored to the user’s live data.',
    );
    setDraftScopes(['todos', 'finance']);
    setNewRuleText('');
  };

  const toggleDraftScope = (scope: AgentToolScope) => {
    setDraftScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  };

  const handleSaveAgent = () => {
    if (!draftName.trim() || !draftModelId.trim()) return;
    if (creatingAgent) {
      const id = store.addAgent({
        name: draftName.trim(),
        role: draftRole.trim() || 'Specialist Agent',
        provider: draftProvider,
        modelId: draftModelId.trim(),
        systemPrompt: draftPrompt.trim(),
        trainingRules: newRuleText.trim() ? [newRuleText.trim()] : [],
        scopes: draftScopes,
        enabled: true,
      });
      setArmedAgentIds((prev) => [...prev, id]);
      setCreatingAgent(false);
      setEditingAgentId(id);
      setNewRuleText('');
    } else if (editingAgentId) {
      if (newRuleText.trim()) {
        store.addAgentTrainingRule(editingAgentId, newRuleText.trim());
        setNewRuleText('');
      }
      store.updateAgent(editingAgentId, {
        name: draftName.trim(),
        role: draftRole.trim() || 'Specialist Agent',
        provider: draftProvider,
        modelId: draftModelId.trim(),
        systemPrompt: draftPrompt.trim(),
        scopes: draftScopes,
      });
      setEditingAgentId(null);
    }
  };

  // --- Parallel Dispatch Handlers ---
  const toggleArmedAgent = (id: string) => {
    setArmedAgentIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleRunParallelDispatch = async () => {
    const mission = dispatchMission.trim();
    const targets = store.agents.filter((a) => armedAgentIds.includes(a.id));
    if (!mission || targets.length === 0 || dispatching) return;

    setDispatching(true);
    setDispatchResults(
      targets.map((a) => ({
        agentId: a.id,
        agentName: a.name,
        modelId: a.modelId,
        status: 'running',
        text: 'Running mission...',
      })),
    );

    await Promise.all(
      targets.map(async (agent) => {
        const res = await runAgentMission(agent, mission, store, []);
        setDispatchResults((prev) =>
          prev.map((card) =>
            card.agentId === agent.id
              ? {
                  ...card,
                  status: res.ok ? 'done' : 'error',
                  text: res.text,
                  usedModel: res.usedModel,
                  elapsedMs: res.elapsedMs,
                  actionsApplied: res.actionsApplied,
                  links: res.links,
                }
              : card,
          ),
        );
      }),
    );

    setDispatching(false);
  };

  // --- Model Usage Window Computations ---
  const activeUsageKey = `${activeTarget.provider}::${activeTarget.modelId}`;
  const activeUsageStat = store.modelUsage[activeUsageKey];
  const activeRequestsToday =
    activeUsageStat?.dayKey === todayKey ? activeUsageStat.requestsToday : 0;
  const activeContextPct = Math.min(
    100,
    Math.round((activeThreadTokens / Math.max(1, activeModelSpec.contextWindow)) * 1000) / 10,
  );

  const usageSummary = (() => {
    let callsToday = 0;
    let tokensToday = 0;
    for (const stat of Object.values(store.modelUsage)) {
      if (stat.dayKey === todayKey) {
        callsToday += stat.requestsToday;
        tokensToday += stat.inputTokensToday + stat.outputTokensToday;
      }
    }
    return { callsToday, tokensToday };
  })();

  const usageCatalog: Array<{
    key: string;
    spec: ModelPreset;
    assignedAgentName?: string;
    isActiveChat: boolean;
  }> = (() => {
    const seen = new Set<string>();
    const items: Array<{
      key: string;
      spec: ModelPreset;
      assignedAgentName?: string;
      isActiveChat: boolean;
    }> = [];

    const addItem = (provider: AIProviderId, modelId: string) => {
      const key = `${provider}::${modelId}`;
      if (seen.has(key)) return;
      seen.add(key);
      const spec = getModelWindowSpec(modelId, provider);
      const assigned = store.agents.find(
        (a) => a.provider === provider && a.modelId === modelId,
      );
      items.push({
        key,
        spec,
        assignedAgentName: assigned?.name,
        isActiveChat: key === activeUsageKey,
      });
    };

    // 1. Active chat model & all assigned Crew models first
    addItem(activeTarget.provider, activeTarget.modelId);
    for (const ag of store.agents) {
      addItem(ag.provider, ag.modelId);
    }
    // 2. Any model with recorded usage history
    for (const stat of Object.values(store.modelUsage)) {
      addItem(stat.provider, stat.modelId);
    }
    // 3. Full preset catalog
    for (const preset of MODEL_PRESETS) {
      addItem(preset.provider, preset.id);
    }

    const filtered =
      usageFilter === 'all'
        ? items
        : items.filter((item) => {
            const st = store.modelUsage[item.key];
            return (
              item.isActiveChat ||
              Boolean(item.assignedAgentName) ||
              (st?.requestsTotal ?? 0) > 0
            );
          });

    return filtered.sort((a, b) => {
      if (a.isActiveChat !== b.isActiveChat) return a.isActiveChat ? -1 : 1;
      const sa = store.modelUsage[a.key]?.requestsToday ?? 0;
      const sb = store.modelUsage[b.key]?.requestsToday ?? 0;
      if (sa !== sb) return sb - sa;
      if (Boolean(a.assignedAgentName) !== Boolean(b.assignedAgentName)) {
        return a.assignedAgentName ? -1 : 1;
      }
      return 0;
    });
  })();

  const handleUseModelFromUsage = (spec: ModelPreset) => {
    const existing = store.agents.find(
      (a) => a.provider === spec.provider && a.modelId === spec.id,
    );
    if (existing) {
      setSelectedAgentId(existing.id);
      setTab('chat');
      return;
    }
    setEditingAgentId(null);
    setCreatingAgent(true);
    setDraftName(spec.label.replace(/\s*\(.*?\)\s*/g, '').slice(0, 24));
    setDraftRole(spec.bestFor.slice(0, 56));
    setDraftProvider(spec.provider);
    setDraftModelId(spec.id);
    setDraftPrompt(
      `You are a specialist assistant powered by ${spec.label}. ${spec.bestFor}`,
    );
    setDraftScopes(['finance', 'shopping', 'todos', 'crm']);
    setNewRuleText('');
    setTab('crew');
  };

  const rightRailOffset = layout.railEdge === 'right' ? layout.railWidth : 0;
  const dockedRightWidth = layout.isDualPane
    ? Math.max(
        350,
        layout.width - layout.railWidth - layout.leftPaneWidth - layout.hingeGutter,
      )
    : undefined;

  const renderCrewTrainerForm = () => {
    const basePresets = MODEL_PRESETS.filter(
      (p) => p.provider === draftProvider,
    );
    const syncedOmniPresets =
      draftProvider === 'omniroute'
        ? (store.settings.omniRouteSyncedModels ?? [])
            .filter((id) => !basePresets.some((bp) => bp.id === id))
            .map((id) => ({
              id,
              label: id,
              provider: 'omniroute' as AIProviderId,
              freeTier: true,
              note: 'Live synced from your OmniRoute gateway',
            }))
        : [];
    const filteredPresets = [...basePresets, ...syncedOmniPresets];

    return (
      <ScrollView
        style={[styles.tabBodyScroll, { backgroundColor: theme.bg }]}
        contentContainerStyle={styles.crewScrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.trainerHeaderRow}>
          <Text style={[styles.trainerTitle, { color: theme.ink }]}>
            {creatingAgent ? 'New Specialist Agent' : `Train · ${editingAgent?.name ?? ''}`}
          </Text>
          <Pressable
            onPress={() => {
              setCreatingAgent(false);
              setEditingAgentId(null);
            }}
            style={styles.inlineCloseBtn}
          >
            <Text style={[styles.inlineCloseText, { color: theme.inkSecondary }]}>
              Back
            </Text>
          </Pressable>
        </View>

        <View
          style={[
            styles.trainerCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
            Agent Name
          </Text>
          <TextInput
            value={draftName}
            onChangeText={setDraftName}
            placeholder="e.g. Budget Hawk, Meal Prepper"
            placeholderTextColor={theme.inkMuted}
            dir="auto"
            style={[
              styles.fieldInput,
              {
                color: theme.ink,
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.border,
              },
            ]}
          />

          <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
            Role / Specialty
          </Text>
          <TextInput
            value={draftRole}
            onChangeText={setDraftRole}
            placeholder="e.g. Cuts recurring bills & plans meals"
            placeholderTextColor={theme.inkMuted}
            dir="auto"
            style={[
              styles.fieldInput,
              {
                color: theme.ink,
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.border,
              },
            ]}
          />

          <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
            Provider
          </Text>
          <View style={styles.chipWrapRow}>
            {(
              [
                { id: 'nvidia', label: 'NVIDIA NIM' },
                { id: 'omniroute', label: 'OmniRoute' },
                { id: 'gemini', label: 'Gemini' },
                { id: 'groq', label: 'Groq' },
                { id: 'openrouter', label: 'OpenRouter' },
                { id: 'custom', label: 'Custom URL' },
              ] as const
            ).map((p) => {
              const active = draftProvider === p.id;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    setDraftProvider(p.id);
                    const first = MODEL_PRESETS.find((m) => m.provider === p.id);
                    if (first) setDraftModelId(first.id);
                  }}
                  style={[
                    styles.selectPill,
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
                      styles.selectPillText,
                      { color: active ? theme.accentInk : theme.inkSecondary },
                    ]}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
            Model Preset (or type any Model ID below)
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.horizontalScroll}
            contentContainerStyle={styles.presetRow}
          >
            {filteredPresets.map((preset) => {
              const active = draftModelId === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => {
                    setDraftProvider(preset.provider);
                    setDraftModelId(preset.id);
                  }}
                  style={[
                    styles.selectPill,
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
                      styles.selectPillText,
                      { color: active ? theme.accentText : theme.ink },
                    ]}
                  >
                    {preset.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <TextInput
            value={draftModelId}
            onChangeText={setDraftModelId}
            placeholder="e.g. auto/cheap, openai/gpt-oss-120b, or google/gemma-4-31b-it:free"
            placeholderTextColor={theme.inkMuted}
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.fieldInput,
              {
                color: theme.ink,
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.border,
                fontFamily: FONT_MONO,
              },
            ]}
          />

          <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
            System Playbook (How this agent thinks)
          </Text>
          <TextInput
            value={draftPrompt}
            onChangeText={setDraftPrompt}
            placeholder="Define this agent's personality, task focus, and output style..."
            placeholderTextColor={theme.inkMuted}
            multiline
            numberOfLines={3}
            dir="auto"
            style={[
              styles.fieldTextArea,
              {
                color: theme.ink,
                backgroundColor: theme.surfaceSubtle,
                borderColor: theme.border,
              },
            ]}
          />

          <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
            App Tools Access
          </Text>
          <View style={styles.chipWrapRow}>
            {ALL_SCOPES.map((sc) => {
              const active = draftScopes.includes(sc.id);
              return (
                <Pressable
                  key={sc.id}
                  onPress={() => toggleDraftScope(sc.id)}
                  style={[
                    styles.selectPill,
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
                      styles.selectPillText,
                      { color: active ? theme.accentText : theme.inkSecondary },
                    ]}
                  >
                    {sc.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Persistent Training Rules (Memory) */}
          <Text style={[styles.fieldLabel, { color: theme.inkSecondary }]}>
            Training Rules &amp; Learned Preferences
          </Text>
          {editingAgent && editingAgent.trainingRules.length > 0 && (
            <View style={styles.rulesList}>
              {editingAgent.trainingRules.map((rule, idx) => (
                <View
                  key={`${editingAgent.id}_r_${idx}`}
                  style={[
                    styles.ruleItem,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text dir="auto" style={[styles.ruleText, { color: theme.ink }]}>
                    {rule}
                  </Text>
                  <Pressable
                    onPress={() =>
                      store.removeAgentTrainingRule(editingAgent.id, idx)
                    }
                    style={{ padding: 4, cursor: 'pointer' }}
                  >
                    <X size={13} color={theme.inkMuted} strokeWidth={2} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          <View style={styles.addRuleRow}>
            <TextInput
              value={newRuleText}
              onChangeText={setNewRuleText}
              onSubmitEditing={() => {
                if (editingAgent && newRuleText.trim()) {
                  store.addAgentTrainingRule(editingAgent.id, newRuleText);
                  setNewRuleText('');
                }
              }}
              placeholder="Teach a rule (e.g. Always reply in bullets)..."
              placeholderTextColor={theme.inkMuted}
              dir="auto"
              style={[
                styles.fieldInput,
                {
                  flex: 1,
                  color: theme.ink,
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.border,
                },
              ]}
            />
            {editingAgent && (
              <Pressable
                onPress={() => {
                  if (newRuleText.trim()) {
                    store.addAgentTrainingRule(editingAgent.id, newRuleText);
                    setNewRuleText('');
                  }
                }}
                style={[styles.addRuleBtn, { backgroundColor: theme.accentSoft }]}
              >
                <Plus size={16} color={theme.accentText} strokeWidth={2.2} />
              </Pressable>
            )}
          </View>

          <View style={styles.trainerFooterRow}>
            {editingAgent && store.agents.length > 1 ? (
              <Pressable
                onPress={() => {
                  store.deleteAgent(editingAgent.id);
                  setEditingAgentId(null);
                  if (selectedAgentId === editingAgent.id) {
                    setSelectedAgentId('auto');
                  }
                }}
                style={[styles.deleteAgentBtn, { backgroundColor: theme.dangerSoft }]}
              >
                <Trash2 size={14} color={theme.danger} strokeWidth={2} />
                <Text style={[styles.deleteAgentText, { color: theme.danger }]}>
                  Delete
                </Text>
              </Pressable>
            ) : (
              <View />
            )}

            <Pressable
              onPress={handleSaveAgent}
              style={[styles.saveAgentBtn, { backgroundColor: theme.accent }]}
            >
              <Text style={[styles.saveAgentText, { color: theme.accentInk }]}>
                {creatingAgent ? 'Create Agent' : 'Save Agent'}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    );
  };

  return (
    <View
      style={[
        styles.overlayRoot,
        layout.isDualPane ? styles.overlayDocked : styles.overlayFull,
        layout.isDualPane && rightRailOffset > 0
          ? { right: rightRailOffset }
          : undefined,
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
          <View style={[styles.headerLeft, { flex: 1, minWidth: 0 }]}>
            <View
              style={[styles.headerIcon, { backgroundColor: theme.accentSoft }]}
            >
              <Bot size={16} color={theme.accentText} strokeWidth={2} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                numberOfLines={1}
                style={[styles.headerTitle, { color: theme.ink }]}
              >
                Agent Crew
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.headerSub, { color: theme.inkMuted }]}
              >
                {connectedProviders.length > 0
                  ? `${store.agents.length} agents · ${connectedProviders.join(' + ')}`
                  : `${store.agents.length} agents · Saved locally`}
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            {tab === 'chat' && !liveCallOpen && (
              <>
                <Pressable
                  nativeID="assistant-live-call-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Start real-time voice conversation"
                  onPress={handleStartLiveCall}
                  style={({ pressed }) => [
                    styles.liveCallHeaderBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <PhoneCall size={13} color={theme.accentInk} strokeWidth={2.2} />
                  <Text
                    style={[
                      styles.liveCallHeaderText,
                      { color: theme.accentInk },
                    ]}
                  >
                    Talk
                  </Text>
                </Pressable>

                <Pressable
                  nativeID="assistant-voice-lang-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Switch voice language between English and Hebrew"
                  onPress={() =>
                    store.updateSettings({
                      voiceLang: voiceLang === 'he-IL' ? 'en-US' : 'he-IL',
                    })
                  }
                  style={({ pressed }) => [
                    styles.headerPillBtn,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.headerPillText,
                      { color: theme.inkSecondary },
                    ]}
                  >
                    {voiceLang === 'he-IL' ? 'עב' : 'EN'}
                  </Text>
                </Pressable>

                <Pressable
                  nativeID="assistant-autospeak-btn"
                  accessibilityRole="button"
                  accessibilityLabel={
                    voiceAutoSpeak
                      ? 'Disable spoken AI replies'
                      : 'Enable spoken AI replies'
                  }
                  onPress={() => {
                    const next = !voiceAutoSpeak;
                    store.updateSettings({ voiceAutoSpeak: next });
                    if (!next) {
                      stopSpeaking();
                      setSpeakingMsgId(null);
                    } else {
                      unlockSpeech();
                    }
                  }}
                  style={({ pressed }) => [
                    styles.closeBtn,
                    {
                      backgroundColor: voiceAutoSpeak
                        ? theme.accentSoft
                        : theme.surfaceSubtle,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  {voiceAutoSpeak ? (
                    <Volume2
                      size={15}
                      color={theme.accentText}
                      strokeWidth={2}
                    />
                  ) : (
                    <VolumeX
                      size={15}
                      color={theme.inkSecondary}
                      strokeWidth={2}
                    />
                  )}
                </Pressable>

                {savedThread.length > 0 && (
                  <Pressable
                    nativeID="assistant-clear-chat-btn"
                    accessibilityRole="button"
                    accessibilityLabel="Clear saved chat history"
                    onPress={() => {
                      stopSpeaking();
                      setSpeakingMsgId(null);
                      store.clearChatThread(selectedAgentId);
                    }}
                    style={({ pressed }) => [
                      styles.closeBtn,
                      {
                        backgroundColor: theme.surfaceSubtle,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Trash2
                      size={14}
                      color={theme.inkSecondary}
                      strokeWidth={2}
                    />
                  </Pressable>
                )}
              </>
            )}

            {liveCallOpen && (
              <Pressable
                nativeID="live-call-lang-btn"
                accessibilityRole="button"
                accessibilityLabel="Switch voice language"
                onPress={() =>
                  store.updateSettings({
                    voiceLang: voiceLang === 'he-IL' ? 'en-US' : 'he-IL',
                  })
                }
                style={({ pressed }) => [
                  styles.headerPillBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.headerPillText,
                    { color: theme.inkSecondary },
                  ]}
                >
                  {voiceLang === 'he-IL' ? 'עב' : 'EN'}
                </Text>
              </Pressable>
            )}

            <Pressable
              nativeID="assistant-close-btn"
              accessibilityRole="button"
              accessibilityLabel="Close Agent Crew"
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
        </View>

        {/* ================= LIVE REAL-TIME VOICE CALL MODE ================= */}
        {liveCallOpen ? (
          <View
            nativeID="live-voice-call-panel"
            style={[styles.liveCallStage, { backgroundColor: theme.bg }]}
          >
            {/* Active Agent, Timer, Status & In-Call Quick Switchers */}
            <View style={styles.liveCallTopMeta}>
              <View style={styles.liveCallTitleRow}>
                <Pressable
                  nativeID="live-call-switch-agent-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Switch active agent during call"
                  onPress={handleCycleLiveAgent}
                  style={({ pressed }) => [
                    styles.liveAgentPill,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.liveAgentTitle, { color: theme.ink }]}>
                    {activeChatAgent ? activeChatAgent.name : 'LifeApp Assistant'}
                  </Text>
                  <RefreshCw size={12} color={theme.inkMuted} strokeWidth={2} />
                </Pressable>
                <Text style={[styles.liveTimerMono, { color: theme.inkMuted }]}>
                  {formatCallDuration(liveCallSeconds)}
                </Text>
              </View>

              <View style={styles.liveMetaBadgesRow}>
                <View
                  style={[
                    styles.liveStatusPill,
                    {
                      backgroundColor:
                        livePhase === 'listening'
                          ? theme.amberSoft
                          : livePhase === 'speaking'
                            ? theme.accentSoft
                            : theme.surfaceSubtle,
                      borderColor:
                        livePhase === 'listening'
                          ? theme.amber
                          : livePhase === 'speaking'
                            ? theme.accent
                            : theme.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.voiceDot,
                      {
                        backgroundColor:
                          livePhase === 'listening'
                            ? theme.amber
                            : livePhase === 'speaking'
                              ? theme.accent
                              : theme.inkMuted,
                      },
                    ]}
                  />
                  <Text
                    style={[
                      styles.liveStatusText,
                      {
                        color:
                          livePhase === 'listening'
                            ? theme.amberText
                            : livePhase === 'speaking'
                              ? theme.accentText
                              : theme.inkSecondary,
                      },
                    ]}
                  >
                    {livePhase === 'listening'
                      ? 'LISTENING'
                      : livePhase === 'thinking'
                        ? 'THINKING'
                        : livePhase === 'speaking'
                          ? 'SPEAKING'
                          : liveMuted
                            ? 'MUTED'
                            : 'READY'}
                  </Text>
                </View>

                <Pressable
                  nativeID="live-call-voice-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Switch British assistant voice"
                  onPress={handleCycleBritishVoice}
                  style={({ pressed }) => [
                    styles.liveVoiceChip,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Volume2 size={11} color={theme.accentText} strokeWidth={2.1} />
                  <Text
                    numberOfLines={1}
                    style={[styles.liveVoiceChipText, { color: theme.inkSecondary }]}
                  >
                    {getActiveVoiceSummary(preferredVoiceName)}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Acoustic Center Ring + 5-Bar Live Waveform */}
            <Pressable
              nativeID="live-call-ring-btn"
              accessibilityRole="button"
              accessibilityLabel={
                livePhase === 'speaking'
                  ? 'Tap to interrupt and speak'
                  : livePhase === 'listening'
                    ? 'Tap to send what you said'
                    : 'Tap to start listening'
              }
              onPress={handleLivePrimaryAction}
              style={({ pressed }) => [
                styles.liveOuterRing,
                {
                  borderColor:
                    livePhase === 'listening'
                      ? theme.amber
                      : livePhase === 'speaking'
                        ? theme.accent
                        : theme.borderStrong,
                  backgroundColor:
                    livePhase === 'listening'
                      ? theme.amberSoft
                      : livePhase === 'speaking'
                        ? theme.accentSoft
                        : theme.surface,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.liveInnerRing,
                  {
                    backgroundColor:
                      livePhase === 'listening'
                        ? theme.amber
                        : livePhase === 'speaking'
                          ? theme.accent
                          : theme.surfaceSubtle,
                  },
                ]}
              >
                {livePhase === 'listening' ? (
                  <Mic size={28} color="#FFFFFF" strokeWidth={2} />
                ) : livePhase === 'speaking' ? (
                  <Volume2 size={28} color={theme.accentInk} strokeWidth={2} />
                ) : livePhase === 'thinking' ? (
                  <Cpu size={26} color={theme.inkSecondary} strokeWidth={2} />
                ) : (
                  <MicOff size={26} color={theme.inkMuted} strokeWidth={2} />
                )}
              </View>
            </Pressable>

            {/* Animated 5-bar waveform */}
            <View style={styles.liveWaveRow}>
              {[0, 1, 2, 3, 4].map((barIdx) => {
                const isAnimated =
                  livePhase === 'listening' || livePhase === 'speaking';
                const phaseAngle = waveTick * 0.85 + barIdx * 1.15;
                const barHeight = isAnimated
                  ? Math.round(7 + Math.abs(Math.sin(phaseAngle)) * 15)
                  : livePhase === 'thinking'
                    ? barIdx === 2
                      ? 12
                      : 7
                    : 5;
                const barColor =
                  livePhase === 'listening'
                    ? theme.amber
                    : livePhase === 'speaking'
                      ? theme.accent
                      : theme.borderStrong;
                return (
                  <View
                    key={`wave_${barIdx}`}
                    style={[
                      styles.liveWaveBar,
                      { height: barHeight, backgroundColor: barColor },
                    ]}
                  />
                );
              })}
            </View>

            <Text style={[styles.liveHintText, { color: theme.inkMuted }]}>
              {livePhase === 'listening'
                ? 'Speak naturally — pauses send automatically, or tap ring to send now'
                : livePhase === 'thinking'
                  ? `${activeModelSpec.label} is replying...`
                  : livePhase === 'speaking'
                    ? 'Tap ring anytime to interrupt and jump in'
                    : liveNeedsTapPrompt
                      ? 'Tap the ring to reply'
                      : 'Tap the ring to speak'}
            </Text>

            {/* Rolling Multi-Turn Conversation Transcript */}
            <ScrollView
              ref={liveCaptionsScrollRef as never}
              style={styles.liveCaptionsScroll}
              contentContainerStyle={styles.liveCaptionsContent}
            >
              {!!voiceError && (
                <View
                  style={[
                    styles.liveCaptionCard,
                    {
                      backgroundColor: theme.dangerSoft,
                      borderColor: theme.danger,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.liveCaptionBody,
                      { color: theme.danger },
                    ]}
                  >
                    {voiceError}
                  </Text>
                </View>
              )}

              {liveCallLog.map((entry) => {
                const isUser = entry.role === 'user';
                return (
                  <View
                    key={entry.id}
                    style={[
                      styles.liveCaptionCard,
                      {
                        backgroundColor: isUser
                          ? theme.surfaceSubtle
                          : theme.surface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.liveCaptionRole,
                        { color: isUser ? theme.amberText : theme.accentText },
                      ]}
                    >
                      {isUser
                        ? 'YOU'
                        : (entry.agentName ?? 'ASSISTANT').toUpperCase()}
                    </Text>
                    <Text
                      dir="auto"
                      style={[styles.liveCaptionBody, { color: theme.ink }]}
                    >
                      {entry.text}
                    </Text>
                  </View>
                );
              })}

              {!!liveUserCaption && (
                <View
                  style={[
                    styles.liveCaptionCard,
                    {
                      backgroundColor: theme.amberSoft,
                      borderColor: theme.amber,
                    },
                  ]}
                >
                  <Text
                    style={[styles.liveCaptionRole, { color: theme.amberText }]}
                  >
                    YOU (LISTENING...)
                  </Text>
                  <Text
                    dir="auto"
                    style={[styles.liveCaptionBody, { color: theme.ink }]}
                  >
                    {liveUserCaption}
                  </Text>
                </View>
              )}

              {!!liveAiCaption && (
                <View
                  style={[
                    styles.liveCaptionCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.accent,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.liveCaptionRole,
                      { color: theme.accentText },
                    ]}
                  >
                    {(activeChatAgent ? activeChatAgent.name : 'ASSISTANT').toUpperCase()} · LIVE
                  </Text>
                  <Text
                    dir="auto"
                    style={[styles.liveCaptionBody, { color: theme.ink }]}
                  >
                    {liveAiCaption}
                  </Text>
                </View>
              )}

              {liveLinks.length > 0 && (
                <View style={[styles.linksRow, { marginTop: 2 }]}>
                  {liveLinks.map((link) => (
                    <Pressable
                      key={`live_${link.label}`}
                      onPress={() => {
                        handleEndLiveCall();
                        void handleActionLink(link);
                      }}
                      style={[
                        styles.linkChip,
                        { backgroundColor: theme.accentSoft },
                      ]}
                    >
                      <Text
                        style={[
                          styles.linkChipText,
                          { color: theme.accentText },
                        ]}
                      >
                        {link.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </ScrollView>

            {/* Bottom Call Control Bar */}
            <View
              style={[
                styles.liveControlsBar,
                {
                  backgroundColor: theme.surface,
                  borderTopColor: theme.border,
                },
              ]}
            >
              <Pressable
                nativeID="live-call-mute-btn"
                accessibilityRole="button"
                accessibilityLabel={liveMuted ? 'Unmute mic' : 'Mute mic'}
                onPress={handleToggleLiveMute}
                style={({ pressed }) => [
                  styles.liveControlBtn,
                  {
                    backgroundColor: liveMuted
                      ? theme.amberSoft
                      : theme.surfaceSubtle,
                    borderColor: liveMuted ? theme.amber : theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                {liveMuted ? (
                  <MicOff size={18} color={theme.amberText} strokeWidth={2} />
                ) : (
                  <Mic size={18} color={theme.ink} strokeWidth={2} />
                )}
                <Text
                  style={[
                    styles.liveControlLabel,
                    { color: liveMuted ? theme.amberText : theme.inkSecondary },
                  ]}
                >
                  {liveMuted ? 'Muted' : 'Mute'}
                </Text>
              </Pressable>

              <Pressable
                nativeID="live-call-action-btn"
                accessibilityRole="button"
                onPress={handleLivePrimaryAction}
                style={({ pressed }) => [
                  styles.liveControlPrimaryBtn,
                  {
                    backgroundColor:
                      livePhase === 'listening'
                        ? theme.amber
                        : theme.accent,
                    opacity: pressed ? 0.82 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.liveControlPrimaryText,
                    { color: '#FFFFFF' },
                  ]}
                >
                  {livePhase === 'speaking'
                    ? 'Interrupt'
                    : livePhase === 'listening'
                      ? 'Send Now'
                      : livePhase === 'thinking'
                        ? 'Thinking...'
                        : 'Speak'}
                </Text>
              </Pressable>

              <Pressable
                nativeID="live-call-end-btn"
                accessibilityRole="button"
                accessibilityLabel="End live voice conversation"
                onPress={handleEndLiveCall}
                style={({ pressed }) => [
                  styles.liveControlBtn,
                  {
                    backgroundColor: theme.dangerSoft,
                    borderColor: theme.danger,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <PhoneOff size={18} color={theme.danger} strokeWidth={2} />
                <Text
                  style={[styles.liveControlLabel, { color: theme.danger }]}
                >
                  {liveTurnCount > 0 ? 'Save & End' : 'End'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <>
        {/* 4-Tab Switcher: Chat | Crew | Dispatch | Usage */}
        <View
          style={[
            styles.modeTabBar,
            { backgroundColor: theme.railBg, borderBottomColor: theme.border },
          ]}
        >
          {(
            [
              { id: 'chat', label: 'Chat', icon: MessageSquare },
              { id: 'crew', label: 'Crew', icon: Bot },
              { id: 'dispatch', label: 'Dispatch', icon: Cpu },
              { id: 'usage', label: 'Usage', icon: Gauge },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            const Icon = item.icon;
            return (
              <Pressable
                key={item.id}
                nativeID={`assistant-tab-${item.id}`}
                onPress={() => setTab(item.id)}
                style={[
                  styles.modeTabBtn,
                  {
                    backgroundColor: active ? theme.surface : 'transparent',
                    borderColor: active ? theme.border : 'transparent',
                  },
                ]}
              >
                <Icon
                  size={13}
                  color={active ? theme.accentText : theme.inkMuted}
                  strokeWidth={2}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.modeTabText,
                    {
                      color: active ? theme.ink : theme.inkMuted,
                      fontWeight: active ? '600' : '500',
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* ================= TAB 1: CHAT ================= */}
        {tab === 'chat' && (
          <>
            {/* Specialist Agent Selector */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.quickPromptScroll}
              contentContainerStyle={styles.agentStripRow}
            >
              <Pressable
                onPress={() => setSelectedAgentId('auto')}
                style={[
                  styles.agentSelectorChip,
                  {
                    backgroundColor:
                      selectedAgentId === 'auto'
                        ? theme.accent
                        : theme.surfaceSubtle,
                    borderColor:
                      selectedAgentId === 'auto' ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.agentSelectorText,
                    {
                      color:
                        selectedAgentId === 'auto'
                          ? theme.accentInk
                          : theme.inkSecondary,
                    },
                  ]}
                >
                  Auto
                </Text>
              </Pressable>
              {store.agents.map((ag) => {
                const active = selectedAgentId === ag.id;
                return (
                  <Pressable
                    key={ag.id}
                    onPress={() => setSelectedAgentId(ag.id)}
                    style={[
                      styles.agentSelectorChip,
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
                        styles.agentSelectorText,
                        { color: active ? theme.accentInk : theme.ink },
                      ]}
                    >
                      {ag.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Live Model Context Window Bar */}
            <Pressable
              nativeID="chat-context-window-bar"
              accessibilityRole="button"
              accessibilityLabel="Open model usage windows"
              onPress={() => setTab('usage')}
              style={({ pressed }) => [
                styles.contextBar,
                {
                  backgroundColor: theme.surfaceSubtle,
                  borderTopColor: theme.border,
                  borderBottomColor: theme.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <View style={styles.contextBarLeft}>
                <Gauge size={12} color={theme.accentText} strokeWidth={2} />
                <Text
                  numberOfLines={1}
                  style={[styles.contextBarModel, { color: theme.ink }]}
                >
                  {activeModelSpec.label}
                </Text>
              </View>
              <View style={styles.contextBarRight}>
                <Text
                  style={[styles.contextBarMono, { color: theme.inkSecondary }]}
                >
                  {formatCompactTokens(activeThreadTokens)} /{' '}
                  {formatCompactTokens(activeModelSpec.contextWindow)} ctx ·{' '}
                  {activeModelSpec.dailyRequestLimit !== null
                    ? `${activeRequestsToday}/${activeModelSpec.dailyRequestLimit}d`
                    : `${activeRequestsToday} today`}
                </Text>
                <ChevronRight
                  size={12}
                  color={theme.inkMuted}
                  strokeWidth={2}
                />
              </View>
            </Pressable>

            {/* Quick prompts */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[
                styles.quickPromptScroll,
                { borderBottomWidth: 1, borderBottomColor: theme.border },
              ]}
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
                  <Text
                    style={[styles.quickChipText, { color: theme.inkSecondary }]}
                  >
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
                const reasoningOpen = !!expandedReasoning[msg.id];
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
                      {!isUser && (
                        <View style={styles.bubbleMetaRow}>
                          <View style={styles.bubbleMetaLeft}>
                            {!!msg.agentName && (
                              <Text
                                style={[
                                  styles.bubbleAgentName,
                                  { color: theme.accentText },
                                ]}
                              >
                                {msg.agentName}
                              </Text>
                            )}
                            {!!msg.modelLabel && (
                              <Text
                                style={[
                                  styles.bubbleModelTag,
                                  { color: theme.inkMuted },
                                ]}
                              >
                                {msg.modelLabel}
                              </Text>
                            )}
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={
                              speakingMsgId === msg.id
                                ? 'Stop reading aloud'
                                : 'Read reply aloud'
                            }
                            onPress={() =>
                              handleToggleSpeakMessage(msg.id, msg.text)
                            }
                            style={({ pressed }) => [
                              styles.speakMsgBtn,
                              {
                                backgroundColor:
                                  speakingMsgId === msg.id
                                    ? theme.accentSoft
                                    : 'transparent',
                                opacity: pressed ? 0.7 : 1,
                              },
                            ]}
                          >
                            {speakingMsgId === msg.id ? (
                              <Square
                                size={11}
                                color={theme.accentText}
                                strokeWidth={2.2}
                              />
                            ) : (
                              <Volume2
                                size={12}
                                color={theme.inkMuted}
                                strokeWidth={2}
                              />
                            )}
                          </Pressable>
                        </View>
                      )}

                      {!!msg.imageUrl && (
                        <img
                          src={msg.imageUrl}
                          alt="Attached"
                          style={{
                            maxWidth: '100%',
                            maxHeight: 168,
                            borderRadius: 8,
                            objectFit: 'cover',
                            display: 'block',
                          }}
                        />
                      )}

                      {!isUser && !!msg.reasoning && (
                        <View
                          style={[
                            styles.reasoningBox,
                            {
                              backgroundColor: theme.surfaceSubtle,
                              borderColor: theme.border,
                            },
                          ]}
                        >
                          <Pressable
                            onPress={() =>
                              setExpandedReasoning((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            style={styles.reasoningToggleRow}
                          >
                            {reasoningOpen ? (
                              <ChevronDown
                                size={12}
                                color={theme.inkMuted}
                                strokeWidth={2.2}
                              />
                            ) : (
                              <ChevronRight
                                size={12}
                                color={theme.inkMuted}
                                strokeWidth={2.2}
                              />
                            )}
                            <Text
                              style={[
                                styles.reasoningLabel,
                                { color: theme.inkSecondary },
                              ]}
                            >
                              Thinking ({msg.reasoning.length} chars)
                            </Text>
                          </Pressable>
                          {reasoningOpen && (
                            <Text
                              dir="auto"
                              style={[
                                styles.reasoningBody,
                                { color: theme.inkMuted },
                              ]}
                            >
                              {msg.reasoning}
                            </Text>
                          )}
                        </View>
                      )}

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
                    {streamingDraft?.reasoning ? (
                      <View
                        style={[
                          styles.reasoningBox,
                          {
                            backgroundColor: theme.surfaceSubtle,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.reasoningLabel,
                            { color: theme.accentText },
                          ]}
                        >
                          Thinking...
                        </Text>
                        <Text
                          numberOfLines={4}
                          dir="auto"
                          style={[
                            styles.reasoningBody,
                            { color: theme.inkMuted },
                          ]}
                        >
                          {streamingDraft.reasoning}
                        </Text>
                      </View>
                    ) : null}
                    {streamingDraft?.content ? (
                      <Text
                        dir="auto"
                        style={[styles.bubbleText, { color: theme.ink }]}
                      >
                        {streamingDraft.content}
                      </Text>
                    ) : (
                      <Text
                        style={[styles.thinkingText, { color: theme.inkMuted }]}
                      >
                        {activeChatAgent
                          ? `${activeChatAgent.name} (${activeChatAgent.modelId})...`
                          : 'Thinking...'}
                      </Text>
                    )}
                  </View>
                </View>
              )}
            </ScrollView>

            {/* Staged Image Preview */}
            {pendingImage && (
              <View
                style={[
                  styles.imagePreviewBar,
                  {
                    backgroundColor: theme.surface,
                    borderTopColor: theme.border,
                  },
                ]}
              >
                <img
                  src={pendingImage}
                  alt="Preview"
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 6,
                    objectFit: 'cover',
                  }}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[styles.imagePreviewTitle, { color: theme.ink }]}
                  >
                    Image attached
                  </Text>
                  <Text
                    style={[styles.imagePreviewSub, { color: theme.inkMuted }]}
                  >
                    Ready for Nemotron VL / Gemini Vision
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove attached image"
                  onPress={() => setPendingImage(null)}
                  style={[
                    styles.closeBtn,
                    { backgroundColor: theme.surfaceSubtle },
                  ]}
                >
                  <X size={14} color={theme.inkSecondary} strokeWidth={2} />
                </Pressable>
              </View>
            )}

            {/* Live Listening / Voice Error Banner */}
            {(listening || voiceError) && (
              <View
                style={[
                  styles.voiceBanner,
                  {
                    backgroundColor: listening
                      ? theme.amberSoft
                      : theme.dangerSoft,
                    borderTopColor: theme.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.voiceDot,
                    {
                      backgroundColor: listening ? theme.amber : theme.danger,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.voiceBannerText,
                    {
                      color: listening ? theme.amberText : theme.danger,
                    },
                  ]}
                >
                  {listening
                    ? `Listening (${voiceLang === 'he-IL' ? 'עברית' : 'English'}) — speak now, or tap Stop to send`
                    : voiceError}
                </Text>
                {!listening && voiceError && (
                  <Pressable
                    onPress={() => setVoiceError(null)}
                    style={{ padding: 4, cursor: 'pointer' }}
                  >
                    <X size={13} color={theme.danger} strokeWidth={2} />
                  </Pressable>
                )}
              </View>
            )}

            {/* Chat Composer */}
            <View
              style={[
                styles.composerBar,
                {
                  backgroundColor: theme.surface,
                  borderTopColor: theme.border,
                },
              ]}
            >
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePickImage(e)}
                style={{ display: 'none' }}
              />
              <Pressable
                nativeID="assistant-image-btn"
                accessibilityRole="button"
                accessibilityLabel="Attach photo or receipt"
                onPress={() => imageInputRef.current?.click()}
                style={({ pressed }) => [
                  styles.attachBtn,
                  {
                    backgroundColor: pendingImage
                      ? theme.accentSoft
                      : theme.surfaceSubtle,
                    borderColor: pendingImage ? theme.accent : theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <ImagePlus
                  size={17}
                  color={pendingImage ? theme.accentText : theme.inkSecondary}
                  strokeWidth={2}
                />
              </Pressable>
              <TextInput
                nativeID="assistant-chat-input"
                value={input}
                onChangeText={setInput}
                onSubmitEditing={() => void sendPrompt(input)}
                placeholder={
                  listening
                    ? 'Listening...'
                    : pendingImage
                      ? 'Ask about this image (or tap send)...'
                      : activeChatAgent
                        ? `Message or speak to ${activeChatAgent.name}...`
                        : 'Type, tap Mic to speak, or attach a photo...'
                }
                placeholderTextColor={theme.inkMuted}
                returnKeyType="send"
                dir="auto"
                style={[
                  styles.composerInput,
                  {
                    color: theme.ink,
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: listening ? theme.amber : theme.border,
                  },
                ]}
              />
              <Pressable
                nativeID="assistant-mic-btn"
                accessibilityRole="button"
                accessibilityLabel={
                  listening ? 'Stop listening and send' : 'Speak to AI'
                }
                onPress={handleToggleVoiceInput}
                style={({ pressed }) => [
                  styles.attachBtn,
                  {
                    backgroundColor: listening
                      ? theme.amber
                      : theme.surfaceSubtle,
                    borderColor: listening ? theme.amber : theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                {listening ? (
                  <Square size={15} color="#FFFFFF" strokeWidth={2.2} />
                ) : (
                  <Mic size={17} color={theme.inkSecondary} strokeWidth={2} />
                )}
              </Pressable>
              <Pressable
                nativeID="assistant-send-btn"
                accessibilityRole="button"
                accessibilityLabel="Send message"
                onPress={() => void sendPrompt(input)}
                style={({ pressed }) => [
                  styles.sendBtn,
                  {
                    backgroundColor:
                      input.trim() || pendingImage
                        ? theme.accent
                        : theme.surfaceSubtle,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Send
                  size={16}
                  color={
                    input.trim() || pendingImage
                      ? theme.accentInk
                      : theme.inkMuted
                  }
                  strokeWidth={2}
                />
              </Pressable>
            </View>
          </>
        )}

        {/* ================= TAB 2: CREW FARM & TRAINER ================= */}
        {tab === 'crew' &&
          (creatingAgent || editingAgent ? (
            renderCrewTrainerForm()
          ) : (
            <ScrollView
              style={[styles.tabBodyScroll, { backgroundColor: theme.bg }]}
              contentContainerStyle={styles.crewScrollContent}
            >
              <View style={styles.crewTopRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.crewTitle, { color: theme.ink }]}>
                    Your Specialist Crew
                  </Text>
                  <Text style={[styles.crewSub, { color: theme.inkSecondary }]}>
                    Assign a model and train rules for each specialist
                  </Text>
                </View>
                <Pressable
                  nativeID="crew-new-agent-btn"
                  accessibilityRole="button"
                  onPress={openCreateAgent}
                  style={({ pressed }) => [
                    styles.newAgentBtn,
                    {
                      backgroundColor: theme.accent,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Plus size={14} color={theme.accentInk} strokeWidth={2.2} />
                  <Text
                    style={[styles.newAgentText, { color: theme.accentInk }]}
                  >
                    New
                  </Text>
                </Pressable>
              </View>

              <View style={styles.crewList}>
                {store.agents.map((agent) => {
                  const isFree =
                    agent.provider === 'nvidia' ||
                    agent.provider === 'omniroute' ||
                    agent.provider === 'gemini' ||
                    agent.provider === 'groq' ||
                    agent.modelId.includes(':free') ||
                    agent.modelId === 'openrouter/free' ||
                    agent.modelId === 'kilo-auto/free' ||
                    agent.modelId === 'moonshotai/kimi-k3.1-pro';
                  return (
                    <View
                      key={agent.id}
                      style={[
                        styles.agentCard,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <View style={styles.agentCardTop}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <View style={styles.agentCardTitleRow}>
                            <Text
                              style={[
                                styles.agentCardName,
                                { color: theme.ink },
                              ]}
                            >
                              {agent.name}
                            </Text>
                            {isFree && (
                              <View
                                style={[
                                  styles.freeBadge,
                                  { backgroundColor: theme.accentSoft },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.freeBadgeText,
                                    { color: theme.accentText },
                                  ]}
                                >
                                  FREE
                                </Text>
                              </View>
                            )}
                          </View>
                          <Text
                            style={[
                              styles.agentCardRole,
                              { color: theme.inkSecondary },
                            ]}
                          >
                            {agent.role}
                          </Text>
                        </View>

                        <View style={styles.agentCardActions}>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              setSelectedAgentId(agent.id);
                              setTab('chat');
                            }}
                            style={[
                              styles.agentMiniBtn,
                              {
                                backgroundColor: theme.accentSoft,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.agentMiniBtnText,
                                { color: theme.accentText },
                              ]}
                            >
                              Chat
                            </Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Train ${agent.name}`}
                            onPress={() => openEditAgent(agent)}
                            style={[
                              styles.agentIconBtn,
                              {
                                backgroundColor: theme.surfaceSubtle,
                                borderColor: theme.border,
                              },
                            ]}
                          >
                            <Pencil
                              size={13}
                              color={theme.inkSecondary}
                              strokeWidth={2}
                            />
                          </Pressable>
                        </View>
                      </View>

                      <View style={styles.agentMetaRow}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.agentModelMono,
                            {
                              color: theme.inkSecondary,
                              backgroundColor: theme.surfaceSubtle,
                            },
                          ]}
                        >
                          {agent.provider} · {agent.modelId}
                        </Text>
                        <Text
                          style={[styles.agentRuleCount, { color: theme.inkMuted }]}
                        >
                          {agent.trainingRules.length}{' '}
                          {agent.trainingRules.length === 1 ? 'rule' : 'rules'}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>

              {!store.settings.omniRouteBaseUrl?.trim() &&
                !store.settings.openRouterApiKey?.trim() &&
                !store.settings.groqApiKey?.trim() && (
                  <View
                    style={[
                      styles.providerHintBox,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Text style={[styles.providerHintTitle, { color: theme.ink }]}>
                      Stack Free Tiers (OmniRoute + Groq + OpenRouter)
                    </Text>
                    <Text
                      style={[
                        styles.providerHintText,
                        { color: theme.inkSecondary },
                      ]}
                    >
                      Connect your OmniRoute gateway (auto/cheap + live model
                      sync) or add free Groq &amp; OpenRouter keys in Settings to
                      unlock Gemma 4 31B, Nemotron 3 Ultra 550B, GPT-OSS 120B,
                      Qwen 3.8, and Kimi. Until then, agents auto-route via your
                      connected Gemini key.
                    </Text>
                    <Pressable
                      onPress={() => {
                        onNavigateModule('settings');
                        if (!layout.isDualPane) onClose();
                      }}
                      style={[
                        styles.linkChip,
                        {
                          backgroundColor: theme.accentSoft,
                          alignSelf: 'flex-start',
                          marginTop: 6,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.linkChipText, { color: theme.accentText }]}
                      >
                        Open Settings → AI Providers
                      </Text>
                    </Pressable>
                  </View>
                )}
            </ScrollView>
          ))}

        {/* ================= TAB 3: PARALLEL SWARM DISPATCH ================= */}
        {tab === 'dispatch' && (
          <ScrollView
            style={[styles.tabBodyScroll, { backgroundColor: theme.bg }]}
            contentContainerStyle={styles.crewScrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ gap: 4 }}>
              <Text style={[styles.crewTitle, { color: theme.ink }]}>
                Parallel Crew Dispatch
              </Text>
              <Text style={[styles.crewSub, { color: theme.inkSecondary }]}>
                Send one mission to multiple specialized models at the same time
              </Text>
            </View>

            {/* Arm / disarm agents */}
            <View style={styles.chipWrapRow}>
              {store.agents.map((ag) => {
                const armed = armedAgentIds.includes(ag.id);
                return (
                  <Pressable
                    key={ag.id}
                    onPress={() => toggleArmedAgent(ag.id)}
                    style={[
                      styles.armChip,
                      {
                        backgroundColor: armed
                          ? theme.accentSoft
                          : theme.surface,
                        borderColor: armed ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.armDot,
                        {
                          backgroundColor: armed
                            ? theme.accent
                            : theme.borderStrong,
                        },
                      ]}
                    />
                    <Text
                      style={[
                        styles.armChipText,
                        { color: armed ? theme.accentText : theme.inkSecondary },
                      ]}
                    >
                      {ag.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Mission briefing composer */}
            <View
              style={[
                styles.missionBox,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <TextInput
                nativeID="dispatch-mission-input"
                value={dispatchMission}
                onChangeText={setDispatchMission}
                placeholder="e.g. Prep my week: audit spending, plan 3 high-protein groceries, and list Sunday base tasks..."
                placeholderTextColor={theme.inkMuted}
                multiline
                numberOfLines={3}
                dir="auto"
                style={[styles.missionInput, { color: theme.ink }]}
              />
              <View
                style={[
                  styles.missionFooter,
                  { borderTopColor: theme.border },
                ]}
              >
                <Text style={[styles.missionMeta, { color: theme.inkMuted }]}>
                  {armedAgentIds.length} armed
                </Text>
                <Pressable
                  nativeID="dispatch-run-btn"
                  accessibilityRole="button"
                  disabled={
                    dispatching ||
                    !dispatchMission.trim() ||
                    armedAgentIds.length === 0
                  }
                  onPress={() => void handleRunParallelDispatch()}
                  style={({ pressed }) => [
                    styles.dispatchRunBtn,
                    {
                      backgroundColor:
                        dispatchMission.trim() && armedAgentIds.length > 0
                          ? theme.accent
                          : theme.surfaceSubtle,
                      opacity: pressed || dispatching ? 0.75 : 1,
                    },
                  ]}
                >
                  <Play
                    size={13}
                    color={
                      dispatchMission.trim() && armedAgentIds.length > 0
                        ? theme.accentInk
                        : theme.inkMuted
                    }
                    strokeWidth={2.2}
                  />
                  <Text
                    style={[
                      styles.dispatchRunText,
                      {
                        color:
                          dispatchMission.trim() && armedAgentIds.length > 0
                            ? theme.accentInk
                            : theme.inkMuted,
                      },
                    ]}
                  >
                    {dispatching ? 'Running Crew...' : 'Run in Parallel'}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Live Per-Agent Dispatch Output Deck */}
            {dispatchResults.length > 0 && (
              <View style={styles.crewList}>
                {dispatchResults.map((card) => {
                  const statusColor =
                    card.status === 'done'
                      ? theme.accentText
                      : card.status === 'error'
                        ? theme.danger
                        : theme.amberText;

                  return (
                    <View
                      key={card.agentId}
                      style={[
                        styles.dispatchCard,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <View style={styles.dispatchCardHead}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={[
                              styles.agentCardName,
                              { color: theme.ink },
                            ]}
                          >
                            {card.agentName}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.bubbleModelTag,
                              { color: theme.inkMuted },
                            ]}
                          >
                            {card.usedModel ?? card.modelId}
                            {card.elapsedMs !== undefined
                              ? ` · ${(card.elapsedMs / 1000).toFixed(1)}s`
                              : ''}
                            {card.actionsApplied && card.actionsApplied > 0
                              ? ` · ${card.actionsApplied} updated`
                              : ''}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.dispatchStatusLabel,
                            { color: statusColor },
                          ]}
                        >
                          {card.status === 'running'
                            ? 'RUNNING'
                            : card.status === 'done'
                              ? 'DONE'
                              : 'ERROR'}
                        </Text>
                      </View>

                      <Text
                        dir="auto"
                        style={[styles.bubbleText, { color: theme.ink }]}
                      >
                        {card.text}
                      </Text>

                      {card.links && card.links.length > 0 && (
                        <View style={styles.linksRow}>
                          {card.links.map((link) => (
                            <Pressable
                              key={`${card.agentId}_${link.label}`}
                              onPress={() => void handleActionLink(link)}
                              style={[
                                styles.linkChip,
                                { backgroundColor: theme.accentSoft },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.linkChipText,
                                  { color: theme.accentText },
                                ]}
                              >
                                {link.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        )}

        {/* ================= TAB 4: MODEL USAGE WINDOWS ================= */}
        {tab === 'usage' && (
          <ScrollView
            nativeID="assistant-usage-tab"
            style={[styles.tabBodyScroll, { backgroundColor: theme.bg }]}
            contentContainerStyle={styles.crewScrollContent}
          >
            <View style={styles.crewTopRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.crewTitle, { color: theme.ink }]}>
                  Model Usage Windows
                </Text>
                <Text style={[styles.crewSub, { color: theme.inkSecondary }]}>
                  Context size, free-tier daily quota, and what each model does best
                </Text>
              </View>
              {Object.keys(store.modelUsage).length > 0 && (
                <Pressable
                  nativeID="usage-reset-btn"
                  accessibilityRole="button"
                  onPress={store.resetModelUsage}
                  style={({ pressed }) => [
                    styles.usageResetBtn,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.usageResetText,
                      { color: theme.inkSecondary },
                    ]}
                  >
                    Reset
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Top 3 Live Summary Cards */}
            <View style={styles.usageStatsRow}>
              <View
                style={[
                  styles.usageStatCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.usageStatLabel, { color: theme.inkMuted }]}>
                  CALLS TODAY
                </Text>
                <Text style={[styles.usageStatVal, { color: theme.ink }]}>
                  {usageSummary.callsToday}
                </Text>
              </View>
              <View
                style={[
                  styles.usageStatCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.usageStatLabel, { color: theme.inkMuted }]}>
                  TOKENS TODAY
                </Text>
                <Text style={[styles.usageStatVal, { color: theme.ink }]}>
                  {formatCompactTokens(usageSummary.tokensToday)}
                </Text>
              </View>
              <View
                style={[
                  styles.usageStatCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.usageStatLabel, { color: theme.inkMuted }]}>
                  ACTIVE CTX
                </Text>
                <Text style={[styles.usageStatVal, { color: theme.accentText }]}>
                  {activeContextPct < 1 && activeThreadTokens > 0
                    ? '<1%'
                    : `${Math.round(activeContextPct)}%`}
                </Text>
              </View>
            </View>

            {/* Filter Toggle: Active & Used vs Full Catalog */}
            <View style={styles.usageFilterRow}>
              {(
                [
                  { id: 'active', label: 'Active & Used' },
                  { id: 'all', label: `All Models (${MODEL_PRESETS.length})` },
                ] as const
              ).map((f) => {
                const active = usageFilter === f.id;
                return (
                  <Pressable
                    key={f.id}
                    nativeID={`usage-filter-${f.id}`}
                    onPress={() => setUsageFilter(f.id)}
                    style={[
                      styles.selectPill,
                      {
                        flex: 1,
                        alignItems: 'center',
                        backgroundColor: active
                          ? theme.accentSoft
                          : theme.surface,
                        borderColor: active ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.selectPillText,
                        { color: active ? theme.accentText : theme.inkSecondary },
                      ]}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Per-Model Usage Window Cards */}
            <View style={styles.crewList}>
              {usageCatalog.map(({ key, spec, assignedAgentName, isActiveChat }) => {
                const stat = store.modelUsage[key];
                const reqToday =
                  stat?.dayKey === todayKey ? stat.requestsToday : 0;
                const tokToday =
                  stat?.dayKey === todayKey
                    ? stat.inputTokensToday + stat.outputTokensToday
                    : 0;

                const ctxUsed = isActiveChat
                  ? activeThreadTokens
                  : (stat?.lastPromptTokens ?? 0);
                const ctxRatio = Math.min(
                  1,
                  ctxUsed / Math.max(1, spec.contextWindow),
                );
                const ctxBarColor =
                  ctxRatio > 0.85
                    ? theme.danger
                    : ctxRatio > 0.65
                      ? theme.amber
                      : theme.accent;

                // Determine quota window display (live header > daily cap > RPM cap)
                const hasLiveHeader =
                  typeof stat?.rateLimitRequests === 'number' &&
                  stat.rateLimitRequests > 0 &&
                  typeof stat?.rateLimitRemainingRequests === 'number';

                const quotaUsed = hasLiveHeader
                  ? Math.max(
                      0,
                      stat!.rateLimitRequests! -
                        stat!.rateLimitRemainingRequests!,
                    )
                  : reqToday;
                const quotaLimit = hasLiveHeader
                  ? stat!.rateLimitRequests!
                  : spec.dailyRequestLimit;
                const quotaRatio =
                  quotaLimit && quotaLimit > 0
                    ? Math.min(1, quotaUsed / quotaLimit)
                    : reqToday > 0
                      ? Math.min(1, reqToday / 50)
                      : 0;
                const quotaBarColor =
                  quotaLimit && quotaRatio > 0.85
                    ? theme.danger
                    : quotaLimit && quotaRatio > 0.65
                      ? theme.amber
                      : theme.accent;

                return (
                  <View
                    key={key}
                    style={[
                      styles.usageCard,
                      {
                        backgroundColor: theme.surface,
                        borderColor: isActiveChat ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    {/* Header Row */}
                    <View style={styles.agentCardTop}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={styles.agentCardTitleRow}>
                          <Text
                            numberOfLines={1}
                            style={[styles.agentCardName, { color: theme.ink }]}
                          >
                            {spec.label}
                          </Text>
                          {isActiveChat && (
                            <View
                              style={[
                                styles.freeBadge,
                                { backgroundColor: theme.accent },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.freeBadgeText,
                                  { color: theme.accentInk },
                                ]}
                              >
                                ACTIVE
                              </Text>
                            </View>
                          )}
                        </View>
                        <View style={styles.usageBadgesRow}>
                          <Text
                            style={[
                              styles.usageProviderTag,
                              {
                                color: theme.inkSecondary,
                                backgroundColor: theme.surfaceSubtle,
                              },
                            ]}
                          >
                            {PROVIDER_LABELS[spec.provider]}
                          </Text>
                          {spec.freeTier && (
                            <View
                              style={[
                                styles.freeBadge,
                                { backgroundColor: theme.accentSoft },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.freeBadgeText,
                                  { color: theme.accentText },
                                ]}
                              >
                                FREE
                              </Text>
                            </View>
                          )}
                          {spec.supportsVision && (
                            <View
                              style={[
                                styles.freeBadge,
                                { backgroundColor: theme.amberSoft },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.freeBadgeText,
                                  { color: theme.amberText },
                                ]}
                              >
                                VISION
                              </Text>
                            </View>
                          )}
                          {spec.supportsThinking && (
                            <View
                              style={[
                                styles.freeBadge,
                                { backgroundColor: theme.surfaceSubtle },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.freeBadgeText,
                                  { color: theme.inkSecondary },
                                ]}
                              >
                                THINK
                              </Text>
                            </View>
                          )}
                          {!!assignedAgentName && (
                            <Text
                              numberOfLines={1}
                              style={[
                                styles.usageAssignedText,
                                { color: theme.inkMuted },
                              ]}
                            >
                              · {assignedAgentName}
                            </Text>
                          )}
                        </View>
                      </View>

                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleUseModelFromUsage(spec)}
                        style={({ pressed }) => [
                          styles.agentMiniBtn,
                          {
                            backgroundColor: theme.accentSoft,
                            opacity: pressed ? 0.78 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.agentMiniBtnText,
                            { color: theme.accentText },
                          ]}
                        >
                          {assignedAgentName ? 'Chat' : 'Use'}
                        </Text>
                      </Pressable>
                    </View>

                    {/* Meter 1: Context Window */}
                    <View style={styles.meterBlock}>
                      <View style={styles.meterHeaderRow}>
                        <Text
                          style={[
                            styles.meterLabel,
                            { color: theme.inkSecondary },
                          ]}
                        >
                          Context Window
                        </Text>
                        <Text
                          style={[styles.meterValue, { color: theme.ink }]}
                        >
                          {formatCompactTokens(ctxUsed)} /{' '}
                          {formatCompactTokens(spec.contextWindow)} tokens
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.meterTrack,
                          { backgroundColor: theme.surfaceSubtle },
                        ]}
                      >
                        <View
                          style={[
                            styles.meterFill,
                            {
                              width: `${Math.max(ctxUsed > 0 ? 3 : 0, Math.round(ctxRatio * 100))}%`,
                              backgroundColor: ctxBarColor,
                            },
                          ]}
                        />
                      </View>
                    </View>

                    {/* Meter 2: Daily / Rate Quota Window */}
                    <View style={styles.meterBlock}>
                      <View style={styles.meterHeaderRow}>
                        <Text
                          style={[
                            styles.meterLabel,
                            { color: theme.inkSecondary },
                          ]}
                        >
                          {hasLiveHeader
                            ? 'Live Quota Window'
                            : quotaLimit
                              ? 'Daily Free Window'
                              : 'Rate Limit Window'}
                        </Text>
                        <Text
                          style={[styles.meterValue, { color: theme.ink }]}
                        >
                          {hasLiveHeader
                            ? `${stat!.rateLimitRemainingRequests} / ${stat!.rateLimitRequests} left`
                            : quotaLimit
                              ? `${reqToday} / ${quotaLimit} today`
                              : `${reqToday} today · ${spec.rpmLimit ? `${spec.rpmLimit} RPM` : 'Auto'}`}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.meterTrack,
                          { backgroundColor: theme.surfaceSubtle },
                        ]}
                      >
                        <View
                          style={[
                            styles.meterFill,
                            {
                              width: `${Math.max(quotaUsed > 0 ? 3 : 0, Math.round(quotaRatio * 100))}%`,
                              backgroundColor: quotaBarColor,
                            },
                          ]}
                        />
                      </View>
                    </View>

                    {/* Compact Spec Strip */}
                    <View style={styles.usageSpecsStrip}>
                      <Text
                        style={[styles.usageSpecMono, { color: theme.inkMuted }]}
                      >
                        Max out {formatCompactTokens(spec.maxOutputTokens)}
                      </Text>
                      {spec.rpmLimit !== null && (
                        <Text
                          style={[
                            styles.usageSpecMono,
                            { color: theme.inkMuted },
                          ]}
                        >
                          · {spec.rpmLimit} RPM
                        </Text>
                      )}
                      {stat && stat.lastLatencyMs > 0 && (
                        <Text
                          style={[
                            styles.usageSpecMono,
                            { color: theme.inkMuted },
                          ]}
                        >
                          · {(stat.lastLatencyMs / 1000).toFixed(1)}s last
                        </Text>
                      )}
                      {tokToday > 0 && (
                        <Text
                          style={[
                            styles.usageSpecMono,
                            { color: theme.accentText },
                          ]}
                        >
                          · {formatCompactTokens(tokToday)} tok today
                        </Text>
                      )}
                    </View>

                    {/* Coaching Tip: Best Used For */}
                    <View
                      style={[
                        styles.usageTipBox,
                        {
                          backgroundColor: theme.surfaceSubtle,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.usageTipText,
                          { color: theme.inkSecondary },
                        ]}
                      >
                        <Text style={{ fontWeight: '700', color: theme.ink }}>
                          Best for:{' '}
                        </Text>
                        {spec.bestFor}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        )}
          </>
        )}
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
    paddingHorizontal: 14,
    paddingVertical: 11,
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
  modeTabBar: {
    flexDirection: 'row',
    padding: 6,
    gap: 5,
    borderBottomWidth: 1,
    flexShrink: 0,
  },
  modeTabBtn: {
    flex: 1,
    height: 31,
    borderRadius: RADII.xs,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    cursor: 'pointer',
  },
  modeTabText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
  },
  quickPromptScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  horizontalScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  agentStripRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
  },
  agentSelectorChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  agentSelectorText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  quickPromptRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  quickChip: {
    paddingHorizontal: 9,
    paddingVertical: 4.5,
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
    maxWidth: '90%',
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 6,
  },
  bubbleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  bubbleAgentName: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '700',
  },
  bubbleModelTag: {
    fontFamily: FONT_MONO,
    fontSize: 10,
  },
  bubbleText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    lineHeight: 19.5,
  },
  thinkingText: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
  },
  linksRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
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
  tabBodyScroll: {
    flex: 1,
  },
  crewScrollContent: {
    padding: 14,
    paddingBottom: 28,
    gap: 12,
  },
  crewTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  crewTitle: {
    fontFamily: FONT_SANS,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.25,
  },
  crewSub: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    marginTop: 2,
  },
  newAgentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADII.sm,
    cursor: 'pointer',
  },
  newAgentText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  crewList: {
    gap: 10,
  },
  agentCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 12,
    gap: 9,
  },
  agentCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  agentCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  agentCardName: {
    fontFamily: FONT_SANS,
    fontSize: 14.5,
    fontWeight: '700',
  },
  freeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  freeBadgeText: {
    fontFamily: FONT_MONO,
    fontSize: 9.5,
    fontWeight: '700',
  },
  agentCardRole: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    marginTop: 2,
  },
  agentCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  agentMiniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.xs,
    cursor: 'pointer',
  },
  agentMiniBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  agentIconBtn: {
    width: 30,
    height: 30,
    borderRadius: RADII.xs,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  agentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  agentModelMono: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    overflow: 'hidden',
    flexShrink: 1,
  },
  agentRuleCount: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
    flexShrink: 0,
  },
  providerHintBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 13,
    gap: 5,
  },
  providerHintTitle: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '700',
  },
  providerHintText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    lineHeight: 18,
  },
  trainerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  trainerTitle: {
    fontFamily: FONT_SANS,
    fontSize: 15.5,
    fontWeight: '700',
  },
  inlineCloseBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    cursor: 'pointer',
  },
  inlineCloseText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
  },
  trainerCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 14,
    gap: 8,
  },
  fieldLabel: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 4,
  },
  fieldInput: {
    height: 40,
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 11,
    fontFamily: FONT_SANS,
    fontSize: 16,
    outlineStyle: 'none',
    minWidth: 0,
  },
  fieldTextArea: {
    minHeight: 74,
    borderRadius: RADII.sm,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontFamily: FONT_SANS,
    fontSize: 16,
    outlineStyle: 'none',
  },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  selectPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  selectPillText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  rulesList: {
    gap: 6,
  },
  ruleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.xs,
    borderWidth: 1,
  },
  ruleText: {
    flex: 1,
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    lineHeight: 17.5,
  },
  addRuleRow: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  addRuleBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  trainerFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  deleteAgentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: RADII.sm,
    cursor: 'pointer',
  },
  deleteAgentText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  saveAgentBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADII.sm,
    cursor: 'pointer',
  },
  saveAgentText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '600',
  },
  armChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    cursor: 'pointer',
  },
  armDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  armChipText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  missionBox: {
    borderWidth: 1,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  missionInput: {
    minHeight: 74,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONT_SANS,
    fontSize: 16,
    outlineStyle: 'none',
  },
  missionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  missionMeta: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
  },
  dispatchRunBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    cursor: 'pointer',
  },
  dispatchRunText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  dispatchCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 12,
    gap: 8,
  },
  dispatchCardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  dispatchStatusLabel: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
    fontWeight: '700',
  },
  reasoningBox: {
    borderWidth: 1,
    borderRadius: RADII.xs,
    paddingHorizontal: 9,
    paddingVertical: 6,
    gap: 4,
  },
  reasoningToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    cursor: 'pointer',
  },
  reasoningLabel: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
    fontWeight: '600',
  },
  reasoningBody: {
    fontFamily: FONT_MONO,
    fontSize: 11,
    lineHeight: 16,
  },
  imagePreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    flexShrink: 0,
  },
  imagePreviewTitle: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  imagePreviewSub: {
    fontFamily: FONT_SANS,
    fontSize: 11,
  },
  attachBtn: {
    width: 40,
    height: 40,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  headerPillBtn: {
    height: 32,
    paddingHorizontal: 9,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  headerPillText: {
    fontFamily: FONT_MONO,
    fontSize: 11.5,
    fontWeight: '700',
  },
  bubbleMetaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
    flex: 1,
    minWidth: 0,
  },
  speakMsgBtn: {
    width: 24,
    height: 24,
    borderRadius: RADII.xs,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    flexShrink: 0,
  },
  voiceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderTopWidth: 1,
    flexShrink: 0,
  },
  voiceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  voiceBannerText: {
    flex: 1,
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  liveCallHeaderBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    cursor: 'pointer',
  },
  liveCallHeaderText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '700',
  },
  liveCallStage: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 18,
  },
  liveCallTopMeta: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  liveAgentTitle: {
    fontFamily: FONT_SANS,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  liveStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  liveStatusText: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  liveOuterRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    marginBottom: 8,
    cursor: 'pointer',
  },
  liveInnerRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveHintText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  liveCaptionsScroll: {
    flex: 1,
    width: '100%',
  },
  liveCaptionsContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  liveCaptionCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 4,
  },
  liveCaptionRole: {
    fontFamily: FONT_MONO,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  liveCaptionBody: {
    fontFamily: FONT_SANS,
    fontSize: 14.5,
    lineHeight: 21,
  },
  liveControlsBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
    borderTopWidth: 1,
    flexShrink: 0,
  },
  liveControlBtn: {
    minWidth: 84,
    height: 46,
    paddingHorizontal: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    cursor: 'pointer',
  },
  liveControlLabel: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '600',
  },
  liveControlPrimaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  liveControlPrimaryText: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '700',
  },
  liveCallTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  liveAgentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    cursor: 'pointer',
  },
  liveTimerMono: {
    fontFamily: FONT_MONO,
    fontSize: 12.5,
    fontWeight: '600',
  },
  liveMetaBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  liveVoiceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 190,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    cursor: 'pointer',
  },
  liveVoiceChipText: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
  },
  liveWaveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 24,
    marginBottom: 4,
  },
  liveWaveBar: {
    width: 4,
    borderRadius: 2,
  },
  contextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    flexShrink: 0,
    cursor: 'pointer',
  },
  contextBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  contextBarModel: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  contextBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  contextBarMono: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
  },
  usageResetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.xs,
    borderWidth: 1,
    cursor: 'pointer',
  },
  usageResetText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '600',
  },
  usageStatsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  usageStatCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 2,
  },
  usageStatLabel: {
    fontFamily: FONT_MONO,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  usageStatVal: {
    fontFamily: FONT_MONO,
    fontSize: 16,
    fontWeight: '700',
  },
  usageFilterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  usageCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 12,
    gap: 10,
  },
  usageBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
  },
  usageProviderTag: {
    fontFamily: FONT_MONO,
    fontSize: 9.5,
    fontWeight: '600',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    overflow: 'hidden',
  },
  usageAssignedText: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    flexShrink: 1,
  },
  meterBlock: {
    gap: 4,
  },
  meterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  meterLabel: {
    fontFamily: FONT_SANS,
    fontSize: 11.5,
    fontWeight: '600',
  },
  meterValue: {
    fontFamily: FONT_MONO,
    fontSize: 11,
    fontWeight: '600',
  },
  meterTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    width: '100%',
  },
  meterFill: {
    height: '100%',
    borderRadius: 3,
  },
  usageSpecsStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  usageSpecMono: {
    fontFamily: FONT_MONO,
    fontSize: 10.5,
  },
  usageTipBox: {
    borderWidth: 1,
    borderRadius: RADII.xs,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  usageTipText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    lineHeight: 17,
  },
});
