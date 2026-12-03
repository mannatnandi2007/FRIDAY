import { AnimatePresence, motion } from 'motion/react';
import { Volume2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authApi } from '../../services/api/auth.api';
import type { AuthUserProfile } from '../../types/friday';
import { heartbeatAudio } from '../../utils/heartbeatAudio';
import { prepareFemaleVoice } from '../../utils/voiceConfiguration';
import {
  ParticleWave,
  type ParticleWaveMode,
} from '../particles/ParticleWave';
import { VoiceGreeting } from '../particles/VoiceGreeting';

const LAST_SIGNIN_GREETING_KEY = 'friday_last_signin_greeting_idx';

function buildSignInGreetings(firstName: string): string[] {
  return [
    `Hey ${firstName}, what should we do today?`,
    `Welcome back, ${firstName}. What's on our agenda today?`,
    `Hey ${firstName}, systems are online. Where should we start?`,
    `Good to see you, ${firstName}. How can I help you today?`,
    `Hello ${firstName}, I'm ready. What are we tackling today?`,
  ];
}

function pickRandomSignInGreeting(firstName: string): string {
  const pool = buildSignInGreetings(firstName);
  let lastIdx = -1;
  try {
    const raw = window.sessionStorage.getItem(LAST_SIGNIN_GREETING_KEY);
    if (raw !== null) lastIdx = Number.parseInt(raw, 10);
  } catch {
    // ignore storage restrictions
  }

  let idx = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && idx === lastIdx) {
    idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
  }

  try {
    window.sessionStorage.setItem(LAST_SIGNIN_GREETING_KEY, String(idx));
  } catch {
    // ignore storage restrictions
  }

  return pool[idx];
}

interface FirstTimeWelcomeProps {
  mode?: 'first-time' | 'signin';
  user: AuthUserProfile;
  resolvedTheme: 'dark' | 'light';
  onComplete: (updatedUser: AuthUserProfile) => void;
}

export function FirstTimeWelcome({
  mode = 'first-time',
  user,
  resolvedTheme,
  onComplete,
}: FirstTimeWelcomeProps) {
  const firstName = useMemo(
    () => user.name.trim().split(/\s+/)[0] || 'there',
    [user.name],
  );
  const greetingText = useMemo(() => {
    if (mode === 'first-time') {
      return `Hey ${firstName}, I'm FRIDAY, your personal voice intelligence. Ready when you are.`;
    }
    return pickRandomSignInGreeting(firstName);
  }, [firstName, mode]);
  const [stage, setStage] = useState<
    'initializing' | 'online' | 'greeting' | 'finishing'
  >('initializing');
  const [initStepText, setInitStepText] = useState<
    'INITIALIZING FRIDAY' | 'SYSTEM ONLINE'
  >('INITIALIZING FRIDAY');
  const [heartbeatProgress, setHeartbeatProgress] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechEnvelope, setSpeechEnvelope] = useState(0);

  const startedRef = useRef(false);
  const completedRef = useRef(false);
  const rafRef = useRef<number>(0);
  const phaseTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);

  const finalizeOnboarding = useCallback(async () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setStage('finishing');

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }

    if (mode === 'signin') {
      onComplete(user);
      return;
    }

    try {
      const updated = await authApi.completeWelcomeSequence();
      onComplete(updated);
    } catch {
      onComplete({ ...user, has_completed_welcome_sequence: true });
    }
  }, [mode, onComplete, user]);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const run = async () => {
      await prepareFemaleVoice();
      const audioOk = await heartbeatAudio.playInitializationSequence(false);
      setAudioBlocked(!audioOk);

      if (prefersReduced) {
        setHeartbeatProgress(1);
        setInitStepText('SYSTEM ONLINE');
        setStage('greeting');
        return;
      }

      const start = performance.now();
      const duration = 3400;

      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / duration);
        setHeartbeatProgress(p);
        if (p >= 0.78) {
          setInitStepText('SYSTEM ONLINE');
          setStage('online');
        }
        if (p < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = 0;
          phaseTimerRef.current = window.setTimeout(() => {
            setStage('greeting');
          }, 320);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    run();

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (phaseTimerRef.current) window.clearTimeout(phaseTimerRef.current);
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  const handleGreetingComplete = useCallback(() => {
    finishTimerRef.current = window.setTimeout(() => {
      finalizeOnboarding();
    }, 650);
  }, [finalizeOnboarding]);

  const waveMode: ParticleWaveMode =
    stage === 'initializing' || stage === 'online'
      ? 'initializing'
      : isSpeaking
        ? 'speaking'
        : 'idle';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: stage === 'finishing' ? 0 : 1 }}
      transition={{ duration: 0.35 }}
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] graphite-grid ambient-backdrop flex flex-col justify-center"
    >
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Dedicated Particle Wave Region */}
        <div className="lg:col-span-7 h-[36vh] sm:h-[42vh] lg:h-[62vh] w-full rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/45 overflow-hidden">
          <ParticleWave
            mode={waveMode}
            resolvedTheme={resolvedTheme}
            heartbeatProgress={heartbeatProgress}
            audioLevel={isSpeaking ? speechEnvelope : 0}
          />
        </div>

        {/* Dedicated Content / Greeting Card Region */}
        <div className="lg:col-span-5 flex flex-col justify-center min-h-[240px]">
          <AnimatePresence mode="wait">
            {(stage === 'initializing' || stage === 'online') && (
              <motion.div
                key="welcome-init"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
                className="space-y-4"
              >
                <div className="inline-flex items-center gap-2.5 font-mono-tabular text-xs uppercase tracking-[0.26em] text-[#732553] dark:text-[#FF5C8D] font-semibold">
                  <span
                    className={`w-2.5 h-2.5 rounded-full bg-[#FF5C8D] ${
                      initStepText === 'SYSTEM ONLINE' ? '' : 'animate-ping'
                    }`}
                  />
                  <span>{initStepText}</span>
                </div>

                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                  {mode === 'first-time'
                    ? `Welcome, ${firstName}.`
                    : `Welcome back, ${firstName}.`}
                </h1>

                <p className="text-sm text-[var(--text-secondary)]">
                  {initStepText === 'SYSTEM ONLINE'
                    ? mode === 'first-time'
                      ? 'Your FRIDAY workspace is calibrated.'
                      : 'Systems calibrated and ready.'
                    : mode === 'first-time'
                      ? 'Configuring your personal voice intelligence...'
                      : 'Initializing your workspace...'}
                </p>

                {audioBlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      heartbeatAudio.playInitializationSequence(false);
                      setAudioBlocked(false);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[#FF5C8D] transition-colors cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#FF5C8D]" />
                    <span>Tap to activate sound</span>
                  </button>
                )}
              </motion.div>
            )}

            {(stage === 'greeting' || stage === 'finishing') && (
              <motion.div
                key="welcome-greeting"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="space-y-3"
              >
                <VoiceGreeting
                  active
                  muted={false}
                  text={greetingText}
                  badgeLabel={
                    mode === 'first-time'
                      ? 'FRIDAY · FIRST CONTACT'
                      : 'FRIDAY · SYSTEM ONLINE'
                  }
                  onSpeakingChange={(speaking, level) => {
                    setIsSpeaking(speaking);
                    setSpeechEnvelope(level);
                  }}
                  onGreetingComplete={handleGreetingComplete}
                />
                <div className="flex items-center justify-between gap-3 px-1">
                  <p className="text-xs text-[var(--text-muted)]">
                    Entering your Command Center...
                  </p>
                  <button
                    type="button"
                    onClick={finalizeOnboarding}
                    className="text-xs font-medium text-[var(--text-secondary)] hover:text-[#FF5C8D] transition-colors cursor-pointer"
                  >
                    Continue now
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
