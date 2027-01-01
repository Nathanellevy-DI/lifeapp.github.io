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

export interface VoiceSession {
  stop: () => void;
  abort: () => void;
}

export function startVoiceRecognition(options: {
  lang: VoiceLang;
  onInterim: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): VoiceSession | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError(
      'Voice recognition is not supported in this browser. Use iOS Safari or keyboard dictation.',
    );
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = options.lang;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalText = '';
  let latestInterim = '';
  let delivered = false;

  const deliverFinal = () => {
    if (delivered) return;
    delivered = true;
    const text = (finalText || latestInterim).trim();
    if (text) {
      options.onFinal(text);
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
    }
  };

  recognition.onerror = (event) => {
    if (event.error === 'aborted' || event.error === 'no-speech') {
      return;
    }
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      options.onError(
        'Microphone permission denied. Allow Microphone access for Safari in iPhone Settings.',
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
      try {
        recognition.stop();
      } catch {
        // Ignore already stopped
      }
    },
    abort: () => {
      delivered = true;
      try {
        recognition.abort();
      } catch {
        // Ignore
      }
    },
  };
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/<<<ACTION[\s\S]*?>>>/g, '')
    .replace(/```[\s\S]*?```/g, ' code snippet ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>~]/g, '')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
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
  if (!isVoiceOutputSupported()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance('');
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
  const cleaned = cleanTextForSpeech(rawText);
  if (!cleaned) return false;

  try {
    window.speechSynthesis.cancel();
    const hasHebrew = /[\u0590-\u05FF]/.test(cleaned);
    const targetLang = hasHebrew ? 'he-IL' : preferredLang;

    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.lang = targetLang;
    utterance.rate = 1.03;

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = targetLang.slice(0, 2).toLowerCase();
    const match =
      voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (match) {
      utterance.voice = match;
    }

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}
