import { useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface UseWakeWordOptions {
  enabled: boolean;
  paused: boolean; // Pause while Live Voice session owns the microphone
  onWake: (trailingCommand?: string) => void;
}

const WAKE_REGEX = /\b(?:hey|hi|ok|okay)?\s*jarvis\b[,.!?\s]*(.*)$/i;

export function useWakeWord({ enabled, paused, onWake }: UseWakeWordOptions) {
  const [supported, setSupported] = useState(true);
  const [active, setActive] = useState(false);
  const [denied, setDenied] = useState(false);
  const [lastHeard, setLastHeard] = useState('');

  const onWakeRef = useRef(onWake);
  const pausedRef = useRef(paused);
  const enabledRef = useRef(enabled);
  const cooldownRef = useRef(0);
  const pendingTimerRef = useRef<number | null>(null);
  const pendingCmdRef = useRef('');

  useEffect(() => {
    onWakeRef.current = onWake;
  }, [onWake]);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!Ctor) {
      setSupported(false);
      setActive(false);
      return;
    }

    if (!enabled || paused) {
      setActive(false);
      return;
    }

    let disposed = false;
    let recognition: SpeechRecognitionLike | null = null;
    let restartTimer: number | null = null;

    const clearPending = () => {
      if (pendingTimerRef.current) {
        window.clearTimeout(pendingTimerRef.current);
        pendingTimerRef.current = null;
      }
      pendingCmdRef.current = '';
    };

    const startRecognizer = () => {
      if (disposed || !enabledRef.current || pausedRef.current) return;
      try {
        recognition = new Ctor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';

        recognition.onstart = () => {
          if (!disposed) {
            setActive(true);
            setDenied(false);
          }
        };

        recognition.onresult = (event) => {
          let chunk = '';
          let isFinal = false;
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            if (res && res[0]) {
              chunk += ` ${res[0].transcript}`;
              if (res.isFinal) isFinal = true;
            }
          }
          const cleaned = chunk.trim();
          if (!cleaned) return;
          setLastHeard(cleaned);

          const match = cleaned.match(WAKE_REGEX);
          if (!match) {
            // If a wake command is currently collecting trailing words, append them
            if (pendingTimerRef.current && isFinal) {
              const finalCmd = `${pendingCmdRef.current} ${cleaned}`.trim();
              clearPending();
              cooldownRef.current = Date.now() + 1400;
              onWakeRef.current(finalCmd || undefined);
            }
            return;
          }

          const now = Date.now();
          if (now < cooldownRef.current) return;

          const trailing = (match[1] || '').trim();
          if (isFinal) {
            clearPending();
            cooldownRef.current = now + 1400;
            onWakeRef.current(trailing || undefined);
          } else {
            pendingCmdRef.current = trailing;
            if (pendingTimerRef.current) window.clearTimeout(pendingTimerRef.current);
            pendingTimerRef.current = window.setTimeout(() => {
              const cmd = pendingCmdRef.current.trim();
              clearPending();
              cooldownRef.current = Date.now() + 1400;
              onWakeRef.current(cmd || undefined);
            }, 950);
          }
        };

        recognition.onerror = (event) => {
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setDenied(true);
            setActive(false);
            disposed = true;
          }
        };

        recognition.onend = () => {
          if (!disposed) {
            setActive(false);
            restartTimer = window.setTimeout(startRecognizer, 350);
          }
        };

        recognition.start();
      } catch {
        if (!disposed) {
          restartTimer = window.setTimeout(startRecognizer, 900);
        }
      }
    };

    startRecognizer();

    return () => {
      disposed = true;
      clearPending();
      if (restartTimer) window.clearTimeout(restartTimer);
      if (recognition) {
        try {
          recognition.onend = null;
          recognition.stop();
        } catch {
          // ignore
        }
      }
      setActive(false);
    };
  }, [enabled, paused]);

  return { supported, active, denied, lastHeard };
}
