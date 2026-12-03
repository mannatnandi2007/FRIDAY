import { motion } from 'motion/react';
import { Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FRIDAY_VOICE_DEFAULTS,
  loadAvailableVoices,
  selectFridayFemaleVoice,
} from '../../utils/voiceConfiguration';

export const FRIDAY_GREETING_TEXT = 'hey how are you doin?';

interface VoiceGreetingProps {
  active: boolean;
  muted: boolean;
  text?: string;
  badgeLabel?: string;
  preferredVoiceUri?: string;
  onSpeakingChange: (speaking: boolean, level: number) => void;
  onGreetingComplete?: () => void;
}

export function VoiceGreeting({
  active,
  muted,
  text,
  badgeLabel = 'FRIDAY · FIRST CONTACT',
  preferredVoiceUri,
  onSpeakingChange,
  onGreetingComplete,
}: VoiceGreetingProps) {
  const greetingText = text?.trim() || FRIDAY_GREETING_TEXT;
  const greetingWords = useMemo(
    () => greetingText.split(/\s+/),
    [greetingText],
  );
  const [voiceStatus, setVoiceStatus] = useState<
    'idle' | 'speaking' | 'spoken' | 'unavailable'
  >('idle');
  const [selectedVoiceLabel, setSelectedVoiceLabel] = useState<string>('');
  const [revealedWordCount, setRevealedWordCount] = useState(0);

  const attemptedAutoSpeakRef = useRef(false);
  const completedNotifiedRef = useRef(false);
  const envelopeTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const fallbackFinishRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (envelopeTimerRef.current) {
      window.clearInterval(envelopeTimerRef.current);
      envelopeTimerRef.current = null;
    }
    if (revealTimerRef.current) {
      window.clearInterval(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    if (fallbackFinishRef.current) {
      window.clearTimeout(fallbackFinishRef.current);
      fallbackFinishRef.current = null;
    }
  }, []);

  const notifyDoneOnce = useCallback(() => {
    if (completedNotifiedRef.current) return;
    completedNotifiedRef.current = true;
    onGreetingComplete?.();
  }, [onGreetingComplete]);

  const revealWordsGradually = useCallback(() => {
    if (revealTimerRef.current) window.clearInterval(revealTimerRef.current);
    setRevealedWordCount(1);
    let count = 1;
    revealTimerRef.current = window.setInterval(() => {
      count += 1;
      setRevealedWordCount(count);
      if (count >= greetingWords.length && revealTimerRef.current) {
        window.clearInterval(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    }, 240);
  }, [greetingWords.length]);

  const speakGreeting = useCallback(async () => {
    clearTimers();
    revealWordsGradually();

    if (
      muted ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      setVoiceStatus(muted ? 'idle' : 'unavailable');
      onSpeakingChange(false, 0);
      fallbackFinishRef.current = window.setTimeout(notifyDoneOnce, 2200);
      return;
    }

    try {
      const voices = await loadAvailableVoices(450);
      const femaleVoice = selectFridayFemaleVoice(voices, preferredVoiceUri);
      if (femaleVoice) {
        setSelectedVoiceLabel(femaleVoice.name);
      }

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(greetingText);
      if (femaleVoice) utterance.voice = femaleVoice;
      utterance.lang = femaleVoice?.lang || FRIDAY_VOICE_DEFAULTS.lang;
      utterance.rate = FRIDAY_VOICE_DEFAULTS.rate;
      utterance.pitch = FRIDAY_VOICE_DEFAULTS.pitch;

      let playbackStarted = false;

      utterance.onstart = () => {
        playbackStarted = true;
        setVoiceStatus('speaking');
        let tick = 0;
        envelopeTimerRef.current = window.setInterval(() => {
          tick += 1;
          const env = 0.44 + 0.38 * Math.abs(Math.sin(tick * 0.65));
          onSpeakingChange(true, env);
        }, 70);
        onSpeakingChange(true, 0.56);
      };

      utterance.onboundary = (event) => {
        if (typeof event.charIndex === 'number') {
          const spokenSoFar = greetingText.slice(
            0,
            event.charIndex + 1,
          ).trim();
          const wordsSoFar = spokenSoFar ? spokenSoFar.split(/\s+/).length : 1;
          setRevealedWordCount((prev) =>
            Math.max(prev, Math.min(greetingWords.length, wordsSoFar)),
          );
          onSpeakingChange(true, 0.85);
        }
      };

      utterance.onend = () => {
        clearTimers();
        setRevealedWordCount(greetingWords.length);
        setVoiceStatus('spoken');
        onSpeakingChange(false, 0);
        notifyDoneOnce();
      };

      utterance.onerror = () => {
        clearTimers();
        setRevealedWordCount(greetingWords.length);
        setVoiceStatus('unavailable');
        onSpeakingChange(false, 0);
        fallbackFinishRef.current = window.setTimeout(notifyDoneOnce, 1800);
      };

      window.speechSynthesis.speak(utterance);

      // Guard if browser blocks autoplay without user gesture
      window.setTimeout(() => {
        if (
          !playbackStarted &&
          !window.speechSynthesis.speaking &&
          !window.speechSynthesis.pending
        ) {
          setVoiceStatus('unavailable');
          onSpeakingChange(false, 0);
          fallbackFinishRef.current = window.setTimeout(notifyDoneOnce, 2200);
        }
      }, 450);
    } catch {
      setVoiceStatus('unavailable');
      onSpeakingChange(false, 0);
      fallbackFinishRef.current = window.setTimeout(notifyDoneOnce, 2000);
    }
  }, [
    clearTimers,
    greetingText,
    greetingWords.length,
    muted,
    notifyDoneOnce,
    onSpeakingChange,
    preferredVoiceUri,
    revealWordsGradually,
  ]);

  useEffect(() => {
    if (active && !attemptedAutoSpeakRef.current) {
      attemptedAutoSpeakRef.current = true;
      speakGreeting();
    }
  }, [active, speakGreeting]);

  useEffect(() => {
    return () => {
      clearTimers();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [clearTimers]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-3xl border border-white/25 dark:border-[#E9D8C8]/20 bg-white/65 dark:bg-[#1E3442]/70 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-5"
    >
      {/* Subtle Strawberry-to-Eggplant Ambient Corner Highlight */}
      <div
        aria-hidden="true"
        className="absolute -top-20 -right-20 w-56 h-56 rounded-full bg-gradient-to-br from-[#FF5C8D]/25 via-[#732553]/20 to-transparent blur-2xl pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/60 dark:via-[#E9D8C8]/35 to-transparent pointer-events-none"
      />

      <div className="relative z-10 flex items-center justify-between gap-3">
        <span className="font-mono-tabular text-[11px] uppercase tracking-[0.26em] text-[#732553] dark:text-[#FF5C8D] font-semibold">
          {badgeLabel}
        </span>
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono-tabular border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
          {voiceStatus === 'speaking' ? 'Speaking' : 'Female Voice'}
        </span>
      </div>

      <h2
        className="relative z-10 font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight flex flex-wrap gap-x-3 gap-y-1 text-[var(--text-primary)]"
        aria-label={greetingText}
      >
        {greetingWords.map((word, idx) => {
          const visible = idx < revealedWordCount;
          return (
            <motion.span
              key={`${word}-${idx}`}
              initial={false}
              animate={{
                opacity: visible ? 1 : 0.22,
                y: visible ? 0 : 6,
              }}
              transition={{ duration: 0.22 }}
            >
              {word}
            </motion.span>
          );
        })}
      </h2>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 pt-1">
        {voiceStatus === 'speaking' ? (
          <span className="inline-flex items-center gap-2 text-xs font-medium text-[#732553] dark:text-[#FF5C8D]">
            <Volume2 className="w-4 h-4 animate-pulse" />
            <span>
              Speaking{selectedVoiceLabel ? ` (${selectedVoiceLabel})` : ''}
            </span>
          </span>
        ) : voiceStatus === 'unavailable' ? (
          <button
            type="button"
            onClick={() => speakGreeting()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[#FF5C8D] transition-colors cursor-pointer"
          >
            <VolumeX className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>Tap to enable voice greeting</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => speakGreeting()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[#FF5C8D] transition-colors cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#732553] dark:text-[#FF5C8D]" />
            <span>{muted ? 'Unmute in header to hear' : 'Replay greeting'}</span>
          </button>
        )}
      </div>
    </motion.div>
  );
}
