import { useCallback, useEffect, useRef, useState } from 'react';

export type WakeWordStatus =
  | 'off'
  | 'requesting_permission'
  | 'listening_wake'
  | 'paused_hidden'
  | 'paused_speaking'
  | 'capturing_command'
  | 'permission_denied'
  | 'unsupported'
  | 'error';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort?: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface UseWakeWordOptions {
  enabled: boolean;
  isAuthenticated: boolean;
  isSpeaking: boolean;
  isManualMicActive: boolean;
  lang?: string;
  onWakeDetected: (inlineCommand?: string) => void;
}

const WAKE_REGEX = /\b(?:hey|hi|ok|okay)\s+friday\b[,:.!?]?\s*(.*)$/i;

export function playWakeActivationChime(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 320);
  } catch {
    // Ignore audio context errors
  }
}

function getSpeechRecognitionCtor():
  | (new () => BrowserSpeechRecognition)
  | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function useWakeWord({
  enabled,
  isAuthenticated,
  isSpeaking,
  isManualMicActive,
  lang = 'en-IN',
  onWakeDetected,
}: UseWakeWordOptions) {
  const [status, setStatus] = useState<WakeWordStatus>('off');
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [isTabVisible, setIsTabVisible] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? document.visibilityState === 'visible'
      : true,
  );
  const [cooldownActive, setCooldownActive] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);
  const onWakeRef = useRef(onWakeDetected);
  onWakeRef.current = onWakeDetected;

  const stopAll = useCallback((nextStatus: WakeWordStatus = 'off') => {
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStatus(nextStatus);
  }, []);

  // Pause/resume on tab visibility
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => {
      setIsTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!enabled || !isAuthenticated) {
      setErrorDetail(null);
      stopAll('off');
      return;
    }

    if (!isTabVisible) {
      stopAll('paused_hidden');
      return;
    }

    if (isSpeaking) {
      stopAll('paused_speaking');
      return;
    }

    if (isManualMicActive || cooldownActive) {
      stopAll('capturing_command');
      return;
    }

    const RecognitionCtor = getSpeechRecognitionCtor();
    if (
      !RecognitionCtor ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setStatus('unsupported');
      setErrorDetail(
        'This browser does not support foreground wake-phrase speech recognition.',
      );
      return;
    }

    let cancelled = false;

    const startWakeListener = async () => {
      setStatus('requesting_permission');
      setErrorDetail(null);

      try {
        // Avoid duplicate streams
        if (!streamRef.current) {
          streamRef.current = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')) {
          setStatus('permission_denied');
          setErrorDetail(
            'Microphone access was denied. Allow microphone permission in your browser settings to use "Hey FRIDAY".',
          );
        } else {
          setStatus('error');
          setErrorDetail(msg || 'Unable to access microphone.');
        }
        return;
      }

      if (cancelled) {
        stopAll('off');
        return;
      }

      const recognition = new RecognitionCtor();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = (result?.[0]?.transcript || '').trim();
          if (!text) continue;

          const match = text.match(WAKE_REGEX);
          if (match) {
            const trailing = (match[1] || '').trim();
            // Only accept inline trailing command once the phrase segment is final
            if (trailing && !result.isFinal) {
              continue;
            }
            playWakeActivationChime();
            setCooldownActive(true);
            stopAll('capturing_command');
            if (cooldownTimerRef.current) {
              window.clearTimeout(cooldownTimerRef.current);
            }
            cooldownTimerRef.current = window.setTimeout(() => {
              setCooldownActive(false);
            }, 1400);
            onWakeRef.current(trailing || undefined);
            return;
          }
        }
      };

      recognition.onerror = (event) => {
        if (cancelled) return;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorDetail(
            'Microphone permission is blocked. Enable it in browser site settings.',
          );
          stopAll('permission_denied');
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setErrorDetail(`Wake listener paused (${event.error}).`);
        }
      };

      recognition.onend = () => {
        if (cancelled) return;
        // Gently restart foreground listener while still enabled & active
        if (restartTimerRef.current) {
          window.clearTimeout(restartTimerRef.current);
        }
        restartTimerRef.current = window.setTimeout(() => {
          if (!cancelled && recognitionRef.current === recognition) {
            try {
              recognition.start();
            } catch {
              // ignore restart race
            }
          }
        }, 350);
      };

      try {
        recognition.start();
        setStatus('listening_wake');
      } catch {
        setStatus('error');
        setErrorDetail('Could not start foreground wake-phrase listener.');
      }
    };

    startWakeListener();

    return () => {
      cancelled = true;
      stopAll('off');
    };
  }, [
    enabled,
    isAuthenticated,
    isTabVisible,
    isSpeaking,
    isManualMicActive,
    cooldownActive,
    lang,
    stopAll,
  ]);

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) {
        window.clearTimeout(cooldownTimerRef.current);
      }
      stopAll('off');
    };
  }, [stopAll]);

  return {
    status,
    errorDetail,
  };
}
