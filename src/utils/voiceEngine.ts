import type { VoiceLang } from '../types/models';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

let cachedVoices: SpeechSynthesisVoice[] = [];
// Keep strong references to active utterances so iOS Safari GC never kills speech mid-sentence!
const activeUtterances = new Set<SpeechSynthesisUtterance>();

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isVoiceInputSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isVoiceOutputSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

/**
 * Pre-warms browser voices (iOS Safari loads voices asynchronously on voiceschanged).
 */
export function warmVoices(): void {
  if (!isVoiceOutputSupported()) return;
  try {
    const list = window.speechSynthesis.getVoices();
    if (list.length > 0) cachedVoices = list;
    window.speechSynthesis.onvoiceschanged = () => {
      const updated = window.speechSynthesis.getVoices();
      if (updated.length > 0) cachedVoices = updated;
    };
  } catch {
    // Ignore
  }
}

const NOVELTY_VOICE_RE =
  /(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)/i;

// Ranked specifically for a refined, calm, Jarvis-like British male AI assistant voice
const BRITISH_MALE_TOP_RE = /(arthur|jamie|oliver|daniel|malcolm|uk english male|george|ryan)/i;
const PREMIUM_QUALITY_RE = /(premium|enhanced|siri|neural|natural)/i;
const HEBREW_GOOD_RE = /(carmit|enhanced|premium|siri|natural)/i;

function getAllVoices(): SpeechSynthesisVoice[] {
  if (!isVoiceOutputSupported()) return [];
  const live = window.speechSynthesis.getVoices();
  if (live.length > 0) {
    cachedVoices = live;
    return live;
  }
  return cachedVoices;
}

export interface VoiceOption {
  name: string;
  lang: string;
  label: string;
  isBritish: boolean;
}

export function listAvailableVoices(): VoiceOption[] {
  const voices = getAllVoices().filter((v) => !NOVELTY_VOICE_RE.test(v.name));
  const englishOrHebrew = voices.filter((v) => {
    const l = v.lang.toLowerCase();
    return l.startsWith('en') || l.startsWith('he') || l.startsWith('iw');
  });

  const score = (v: SpeechSynthesisVoice): number => {
    let s = 0;
    const l = v.lang.toLowerCase();
    if (l.startsWith('en-gb') || l.startsWith('en_gb')) s += 80;
    if (BRITISH_MALE_TOP_RE.test(v.name)) s += 65;
    if (PREMIUM_QUALITY_RE.test(v.name)) s += 35;
    if (l.startsWith('he') || l.startsWith('iw')) s += 15;
    return s;
  };

  return [...englishOrHebrew]
    .sort((a, b) => score(b) - score(a))
    .slice(0, 18)
    .map((v) => ({
      name: v.name,
      lang: v.lang,
      label: `${v.name} (${v.lang})`,
      isBritish:
        v.lang.toLowerCase().startsWith('en-gb') ||
        v.lang.toLowerCase().startsWith('en_gb'),
    }));
}

export function getActiveVoiceSummary(preferredVoiceName?: string): string {
  const voice = pickBestVoice('en-GB', preferredVoiceName);
  if (!voice) return 'British AI (System)';
  return `${voice.name} · ${voice.lang}`;
}

function pickBestVoice(
  targetLang: string,
  preferredVoiceName?: string,
): SpeechSynthesisVoice | null {
  const voices = getAllVoices();
  if (voices.length === 0) return null;

  const isHebrew =
    targetLang.toLowerCase().startsWith('he') ||
    targetLang.toLowerCase().startsWith('iw');

  // Respect explicit user voice choice for English
  if (!isHebrew && preferredVoiceName) {
    const chosen = voices.find((v) => v.name === preferredVoiceName);
    if (chosen) return chosen;
  }

  if (isHebrew) {
    const hebrewVoices = voices.filter((v) => {
      const l = v.lang.toLowerCase();
      return (l.startsWith('he') || l.startsWith('iw')) && !NOVELTY_VOICE_RE.test(v.name);
    });
    if (hebrewVoices.length === 0) return null;
    hebrewVoices.sort((a, b) => {
      const sa = (HEBREW_GOOD_RE.test(a.name) ? 40 : 0) + (PREMIUM_QUALITY_RE.test(a.name) ? 30 : 0);
      const sb = (HEBREW_GOOD_RE.test(b.name) ? 40 : 0) + (PREMIUM_QUALITY_RE.test(b.name) ? 30 : 0);
      return sb - sa;
    });
    return hebrewVoices[0] ?? null;
  }

  // For English: strongly prefer refined British male voices (Daniel / Arthur / Jamie / Oliver en-GB)
  const enVoices = voices.filter(
    (v) => v.lang.toLowerCase().startsWith('en') && !NOVELTY_VOICE_RE.test(v.name),
  );
  if (enVoices.length === 0) return null;

  const scoreBritishJarvis = (v: SpeechSynthesisVoice): number => {
    let score = 0;
    const l = v.lang.toLowerCase();
    const n = v.name ?? '';
    const isUK = l.startsWith('en-gb') || l.startsWith('en_gb');
    const isMaleUk = BRITISH_MALE_TOP_RE.test(n);

    if (isUK) score += 90;
    if (isMaleUk) score += 75;
    if (isUK && isMaleUk) score += 50; // Daniel / Arthur / Jamie / Oliver (en-GB)
    if (PREMIUM_QUALITY_RE.test(n)) score += 45; // Enhanced / Premium / Siri / Neural
    if (/(siri|enhanced|premium)/i.test(n) && isUK) score += 35;
    if (/(female|martha|serena|kate|stephanie|samantha|victoria|karen)/i.test(n)) {
      score -= 18;
    }
    if (v.localService) score += 5;
    return score;
  };

  enVoices.sort((a, b) => scoreBritishJarvis(b) - scoreBritishJarvis(a));
  return enVoices[0] ?? null;
}

export interface VoiceSession {
  stop: () => void;
  abort: () => void;
}

export function startVoiceRecognition(options: {
  lang: VoiceLang;
  silenceMs?: number;
  onInterim: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onNoSpeech?: (instantStop: boolean) => void;
  onError: (message: string, isAutoBlocked: boolean) => void;
  onEnd: () => void;
}): VoiceSession | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError(
      'Voice recognition is not supported in this browser. Open LifeApp in iPhone Safari to talk live.',
      false,
    );
    return null;
  }

  const recognition = new Ctor();
  // Use en-GB for British recognition when English is selected (understands US & UK accents cleanly)
  recognition.lang = options.lang === 'he-IL' ? 'he-IL' : 'en-GB';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  const silenceMs = options.silenceMs ?? 1950;
  const startedAt = Date.now();
  let finalText = '';
  let latestInterim = '';
  let delivered = false;
  let hadError = false;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;

  const clearSilenceTimer = () => {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  };

  const deliverFinal = () => {
    clearSilenceTimer();
    if (delivered) return;
    delivered = true;
    const text = (finalText || latestInterim).trim();
    if (text) {
      options.onFinal(text);
    } else if (!hadError) {
      const instantStop = Date.now() - startedAt < 650;
      options.onNoSpeech?.(instantStop);
    }
  };

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const res = event.results[i];
      const text = res[0]?.transcript ?? '';
      if (res.isFinal) {
        finalText += `${text} `;
      } else {
        interim += text;
      }
    }
    latestInterim = `${finalText}${interim}`.trim();
    if (latestInterim) {
      options.onInterim(latestInterim);
      clearSilenceTimer();
      silenceTimer = setTimeout(() => {
        try {
          recognition.stop();
        } catch {
          // Ignore
        }
      }, silenceMs);
    }
  };

  recognition.onerror = (event) => {
    clearSilenceTimer();
    if (event.error === 'aborted') {
      delivered = true;
      return;
    }
    if (event.error === 'no-speech') {
      return;
    }
    hadError = true;
    const isAutoBlocked =
      event.error === 'not-allowed' ||
      event.error === 'service-not-allowed' ||
      event.error === 'audio-capture';
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      options.onError(
        'Microphone access needed — tap the ring to speak, or allow Microphone for Safari in iPhone Settings.',
        true,
      );
      return;
    }
    options.onError(`Voice input paused (${event.error}). Tap the ring to continue.`, isAutoBlocked);
  };

  recognition.onend = () => {
    deliverFinal();
    options.onEnd();
  };

  try {
    recognition.start();
  } catch (err) {
    options.onError(
      err instanceof Error ? err.message : 'Tap the ring to start speaking.',
      true,
    );
    return null;
  }

  return {
    stop: () => {
      clearSilenceTimer();
      try {
        recognition.stop();
      } catch {
        // Ignore already stopped
      }
    },
    abort: () => {
      clearSilenceTimer();
      delivered = true;
      try {
        recognition.abort();
      } catch {
        // Ignore
      }
    },
  };
}

/**
 * Turns LLM text into smooth, natural spoken prose (no robot symbols, no chopped markdown).
 */
export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/<<<ACTION[\s\S]*?>>>/g, '')
    .replace(/<<<ACTION[\s\S]*$/g, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/₪\s*(\d[\d.,]*)/g, '$1 shekels')
    .replace(/\$\s*(\d[\d.,]*)/g, '$1 dollars')
    .replace(/€\s*(\d[\d.,]*)/g, '$1 euros')
    .replace(/(\d[\d.,]*)\s*%/g, '$1 percent')
    .replace(/\s*[·•—–]\s*/g, ', ')
    .replace(/[*_`#>~|]/g, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n+/g, ', ')
    .replace(/,\s*,+/g, ', ')
    .replace(/\.\s*,/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Groups speech into smooth full thoughts (~220 chars max) to avoid choppy robotic pauses
 * while staying safely under iOS Safari's long-utterance stall threshold.
 */
function groupForNaturalFlow(text: string): string[] {
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return [];

  const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
  const smoothChunks: string[] = [];
  let buffer = '';

  for (const s of sentences) {
    if (buffer && (buffer.length + 1 + s.length) <= 220) {
      buffer = `${buffer} ${s}`;
    } else {
      if (buffer) smoothChunks.push(buffer);
      if (s.length <= 240) {
        buffer = s;
      } else {
        // Split only ultra-long run-on sentences at natural clause breaks
        const parts = s.split(/(?<=[,;:])\s+/);
        let cur = '';
        for (const p of parts) {
          if (cur && (cur.length + 1 + p.length) > 220) {
            smoothChunks.push(cur);
            cur = p;
          } else {
            cur = cur ? `${cur} ${p}` : p;
          }
        }
        buffer = cur;
      }
    }
  }
  if (buffer) smoothChunks.push(buffer);
  return smoothChunks;
}

export function stopSpeaking(): void {
  activeUtterances.clear();
  if (!isVoiceOutputSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore
  }
}

/**
 * Unlocks iOS Safari speech synthesis inside a direct user gesture before an async AI call finishes.
 */
export function unlockSpeech(): void {
  warmVoices();
  if (!isVoiceOutputSupported()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
  } catch {
    // Ignore
  }
}

function buildUtterance(
  text: string,
  preferredLang: VoiceLang,
  preferredVoiceName?: string,
  rate = 0.96,
): SpeechSynthesisUtterance {
  const hasHebrew = /[\u0590-\u05FF]/.test(text);
  const targetLang = hasHebrew ? 'he-IL' : 'en-GB';
  const voice = pickBestVoice(
    hasHebrew ? 'he-IL' : preferredLang === 'he-IL' ? 'en-GB' : targetLang,
    preferredVoiceName,
  );

  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice?.lang || targetLang;
  // Slightly measured British Jarvis cadence (smooth, composed, warm)
  u.rate = rate;
  u.pitch = hasHebrew ? 1.0 : 0.93;
  if (voice) u.voice = voice;
  return u;
}

export function speakText(
  rawText: string,
  preferredLang: VoiceLang = 'en-US',
  onEnd?: () => void,
  preferredVoiceName?: string,
  rate = 0.96,
): boolean {
  if (!isVoiceOutputSupported()) return false;
  const chunks = groupForNaturalFlow(rawText);
  if (chunks.length === 0) {
    onEnd?.();
    return false;
  }

  try {
    stopSpeaking();
    let remaining = chunks.length;
    let doneCalled = false;
    const complete = () => {
      if (doneCalled) return;
      doneCalled = true;
      onEnd?.();
    };

    for (const chunk of chunks) {
      const u = buildUtterance(chunk, preferredLang, preferredVoiceName, rate);
      activeUtterances.add(u);
      const onFinishOne = () => {
        activeUtterances.delete(u);
        remaining -= 1;
        if (remaining <= 0) complete();
      };
      u.onend = onFinishOne;
      u.onerror = onFinishOne;
      window.speechSynthesis.speak(u);
    }
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

export interface StreamingSpeaker {
  pushText: (fullTextSoFar: string) => void;
  finish: (finalFullText: string) => void;
  stop: () => void;
}

/**
 * Real-time smooth streaming TTS queue with iOS Safari GC protection & watchdog.
 * Speaks complete flowing sentences as they stream in without robotic chopping.
 */
export function createStreamingSpeaker(
  preferredLang: VoiceLang,
  callbacks: {
    onFirstSpeak?: () => void;
    onDone?: () => void;
    preferredVoiceName?: string;
    rate?: number;
  } = {},
): StreamingSpeaker {
  warmVoices();
  const rate = callbacks.rate ?? 0.96;
  let spokenOffset = 0;
  let stopped = false;
  let finished = false;
  let pendingCount = 0;
  let startedSpeaking = false;
  let doneFired = false;
  let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

  const clearWatchdog = () => {
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };

  const fireDone = () => {
    clearWatchdog();
    if (doneFired || stopped) return;
    doneFired = true;
    callbacks.onDone?.();
  };

  const resetWatchdog = (expectedMs: number) => {
    clearWatchdog();
    watchdogTimer = setTimeout(() => {
      if (!stopped && finished && !doneFired) {
        activeUtterances.clear();
        pendingCount = 0;
        fireDone();
      }
    }, Math.max(4500, expectedMs));
  };

  const enqueuePiece = (rawPiece: string) => {
    if (stopped || !isVoiceOutputSupported()) return;
    const chunks = groupForNaturalFlow(rawPiece);
    for (const part of chunks) {
      pendingCount += 1;
      const u = buildUtterance(
        part,
        preferredLang,
        callbacks.preferredVoiceName,
        rate,
      );
      activeUtterances.add(u);
      u.onstart = () => {
        if (!startedSpeaking && !stopped) {
          startedSpeaking = true;
          callbacks.onFirstSpeak?.();
        }
        // ~75ms per char + 2.5s grace so Safari can never hang in SPEAKING
        resetWatchdog(part.length * 80 + 3000);
      };
      const onFinishOne = () => {
        activeUtterances.delete(u);
        pendingCount = Math.max(0, pendingCount - 1);
        if (finished && pendingCount === 0) {
          fireDone();
        }
      };
      u.onend = onFinishOne;
      u.onerror = onFinishOne;
      try {
        window.speechSynthesis.resume?.();
        window.speechSynthesis.speak(u);
      } catch {
        onFinishOne();
      }
    }
  };

  const drainReady = (fullText: string, flushAll: boolean) => {
    if (stopped) return;
    const safeFull = fullText
      .replace(/<<<ACTION[\s\S]*?>>>/g, '')
      .replace(/<<<ACTION[\s\S]*$/g, '');
    if (safeFull.length <= spokenOffset) return;

    let remaining = safeFull.slice(spokenOffset);
    while (remaining.length > 0) {
      // Wait for a full natural sentence (>= 28 chars) so words flow smoothly instead of chopping short phrases
      const boundary = remaining.match(/^([\s\S]*?[.!?](?:\s+|$)|[\s\S]*?\n+)/);
      if (boundary && boundary[1].trim().length >= 28) {
        const piece = boundary[1];
        spokenOffset += piece.length;
        remaining = safeFull.slice(spokenOffset);
        enqueuePiece(piece);
        continue;
      }
      if (!flushAll && remaining.length > 210) {
        const cut = remaining.lastIndexOf(' ', 210);
        const piece = remaining.slice(0, cut > 60 ? cut + 1 : 200);
        spokenOffset += piece.length;
        remaining = safeFull.slice(spokenOffset);
        enqueuePiece(piece);
        continue;
      }
      break;
    }

    if (flushAll && remaining.trim()) {
      spokenOffset = safeFull.length;
      enqueuePiece(remaining);
    }
  };

  return {
    pushText: (fullTextSoFar: string) => {
      if (stopped || finished) return;
      drainReady(fullTextSoFar, false);
    },
    finish: (finalFullText: string) => {
      if (stopped || finished) return;
      finished = true;
      drainReady(finalFullText, true);
      if (pendingCount === 0) {
        fireDone();
      } else {
        resetWatchdog(14000);
      }
    },
    stop: () => {
      stopped = true;
      finished = true;
      pendingCount = 0;
      clearWatchdog();
      stopSpeaking();
    },
  };
}
