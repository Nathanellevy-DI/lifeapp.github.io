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

const PREFERRED_VOICE_RE =
  /(siri|enhanced|premium|natural|ava|zoe|samantha|karen|daniel|moira|tessa|nicky|carmit|google)/i;

function pickBestVoice(targetLang: string): SpeechSynthesisVoice | null {
  if (!isVoiceOutputSupported()) return null;
  const live = window.speechSynthesis.getVoices();
  const voices = live.length > 0 ? live : cachedVoices;
  if (voices.length === 0) return null;

  const exact = targetLang.toLowerCase();
  const prefix = exact.slice(0, 2);

  const candidates = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(prefix),
  );
  if (candidates.length === 0) return null;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    let score = 0;
    const name = v.name ?? '';
    if (v.lang.toLowerCase() === exact) score += 20;
    if (PREFERRED_VOICE_RE.test(name)) score += 35;
    if (/enhanced|premium|siri|natural/i.test(name)) score += 25;
    if (v.localService) score += 5;
    if (NOVELTY_VOICE_RE.test(name)) score -= 100;
    return score;
  };

  candidates.sort((a, b) => scoreVoice(b) - scoreVoice(a));
  return candidates[0] ?? null;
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
  onNoSpeech?: () => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): VoiceSession | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError(
      'Voice recognition is not supported in this browser. Open LifeApp in iPhone Safari to talk live.',
    );
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = options.lang;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  const silenceMs = options.silenceMs ?? 1450;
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
      options.onNoSpeech?.();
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
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      options.onError(
        'Microphone access was blocked. Allow Microphone for Safari in iPhone Settings, then tap the mic again.',
      );
      return;
    }
    options.onError(`Voice input error: ${event.error}`);
  };

  recognition.onend = () => {
    deliverFinal();
    options.onEnd();
  };

  try {
    recognition.start();
  } catch (err) {
    options.onError(
      err instanceof Error ? err.message : 'Could not start microphone.',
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

export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/<<<ACTION[\s\S]*?>>>/g, '')
    .replace(/<<<ACTION[\s\S]*$/g, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>~•·]/g, ' ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitForSpeech(text: string): string[] {
  const cleaned = cleanTextForSpeech(text);
  if (!cleaned) return [];
  // Keep chunks under ~180 chars so iOS Safari speechSynthesis never stalls on long replies
  const rawSentences = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  for (const s of rawSentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if (trimmed.length <= 185) {
      chunks.push(trimmed);
    } else {
      const subParts = trimmed.split(/(?<=[,;:])\s+/);
      let cur = '';
      for (const part of subParts) {
        if ((cur + ' ' + part).trim().length > 180 && cur) {
          chunks.push(cur.trim());
          cur = part;
        } else {
          cur = `${cur} ${part}`.trim();
        }
      }
      if (cur) chunks.push(cur.trim());
    }
  }
  return chunks;
}

export function stopSpeaking(): void {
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

export function speakText(
  rawText: string,
  preferredLang: VoiceLang = 'en-US',
  onEnd?: () => void,
): boolean {
  if (!isVoiceOutputSupported()) return false;
  const chunks = splitForSpeech(rawText);
  if (chunks.length === 0) {
    onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const hasHebrew = /[\u0590-\u05FF]/.test(rawText);
    const targetLang = hasHebrew ? 'he-IL' : preferredLang;
    const voice = pickBestVoice(targetLang);

    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = targetLang;
      utterance.rate = 1.02;
      if (voice) utterance.voice = voice;
      if (index === chunks.length - 1) {
        utterance.onend = () => onEnd?.();
        utterance.onerror = () => onEnd?.();
      }
      window.speechSynthesis.speak(utterance);
    });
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
 * Real-time sentence-by-sentence streaming TTS queue.
 * Speaks the very first sentence as soon as it streams from the LLM for low-latency live conversation.
 */
export function createStreamingSpeaker(
  preferredLang: VoiceLang,
  callbacks: { onFirstSpeak?: () => void; onDone?: () => void } = {},
): StreamingSpeaker {
  warmVoices();
  let spokenOffset = 0;
  let stopped = false;
  let finished = false;
  let pendingCount = 0;
  let startedSpeaking = false;
  let doneFired = false;

  const fireDone = () => {
    if (doneFired || stopped) return;
    doneFired = true;
    callbacks.onDone?.();
  };

  const enqueueChunk = (rawChunk: string) => {
    if (stopped || !isVoiceOutputSupported()) return;
    const cleaned = cleanTextForSpeech(rawChunk);
    if (!cleaned) return;

    const hasHebrew = /[\u0590-\u05FF]/.test(cleaned);
    const targetLang = hasHebrew ? 'he-IL' : preferredLang;
    const voice = pickBestVoice(targetLang);

    const subChunks = splitForSpeech(cleaned);
    for (const part of subChunks) {
      pendingCount += 1;
      const u = new SpeechSynthesisUtterance(part);
      u.lang = targetLang;
      u.rate = 1.02;
      if (voice) u.voice = voice;
      u.onstart = () => {
        if (!startedSpeaking && !stopped) {
          startedSpeaking = true;
          callbacks.onFirstSpeak?.();
        }
      };
      const onFinishOne = () => {
        pendingCount = Math.max(0, pendingCount - 1);
        if (finished && pendingCount === 0) {
          fireDone();
        }
      };
      u.onend = onFinishOne;
      u.onerror = onFinishOne;
      try {
        window.speechSynthesis.speak(u);
      } catch {
        onFinishOne();
      }
    }
  };

  const drainReadySentences = (fullText: string, flushAll: boolean) => {
    if (stopped) return;
    const safeFull = fullText
      .replace(/<<<ACTION[\s\S]*?>>>/g, '')
      .replace(/<<<ACTION[\s\S]*$/g, '');
    if (safeFull.length <= spokenOffset) return;

    let remaining = safeFull.slice(spokenOffset);
    while (remaining.length > 0) {
      const sentenceBoundary = remaining.match(/^([\s\S]*?[.!?](?:\s+|$)|[\s\S]*?\n+)/);
      if (sentenceBoundary && sentenceBoundary[1].trim().length >= 8) {
        const piece = sentenceBoundary[1];
        spokenOffset += piece.length;
        remaining = safeFull.slice(spokenOffset);
        enqueueChunk(piece);
        continue;
      }
      if (!flushAll && remaining.length > 150) {
        const commaIdx = remaining.lastIndexOf(',', 150);
        const spaceIdx = remaining.lastIndexOf(' ', 150);
        const cut = commaIdx > 40 ? commaIdx + 1 : spaceIdx > 40 ? spaceIdx + 1 : 140;
        const piece = remaining.slice(0, cut);
        spokenOffset += piece.length;
        remaining = safeFull.slice(spokenOffset);
        enqueueChunk(piece);
        continue;
      }
      break;
    }

    if (flushAll && remaining.trim()) {
      spokenOffset = safeFull.length;
      enqueueChunk(remaining);
    }
  };

  return {
    pushText: (fullTextSoFar: string) => {
      if (stopped || finished) return;
      drainReadySentences(fullTextSoFar, false);
    },
    finish: (finalFullText: string) => {
      if (stopped || finished) return;
      finished = true;
      drainReadySentences(finalFullText, true);
      if (pendingCount === 0) {
        fireDone();
      }
    },
    stop: () => {
      stopped = true;
      finished = true;
      pendingCount = 0;
      stopSpeaking();
    },
  };
}
