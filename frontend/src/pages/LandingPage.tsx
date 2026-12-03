import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ParticleWave,
  type ParticleWaveMode,
} from '../components/particles/ParticleWave';
import { VoiceGreeting } from '../components/particles/VoiceGreeting';
import { ThemeToggle } from '../components/ThemeToggle';
import type { AppRoute } from '../hooks/useRouter';
import { heartbeatAudio } from '../utils/heartbeatAudio';
import { prepareFemaleVoice } from '../utils/voiceConfiguration';

interface LandingPageProps {
  isAuthenticated: boolean;
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  onNavigate: (route: AppRoute) => void;
}

type AwakeningPhase = 'waiting' | 'initializing' | 'online' | 'greeting';
type FeatureScene = 4 | 5 | 6 | 7 | 8;

const CAPABILITY_SCENES: Record<
  4 | 5 | 6 | 7,
  {
    index: string;
    title: string;
    statement: string;
    detail: string;
    tags: string[];
    waveMode: ParticleWaveMode;
  }
> = {
  4: {
    index: '01 · UNDERSTAND',
    title: 'Not just hearing. Understanding.',
    statement: 'Natural English, Hindi, and Hinglish comprehension.',
    detail:
      'Scattered voice signals reorganize into structured intent while preserving multi-turn conversation context.',
    tags: ['Speech Recognition', 'Intent Extraction', 'Session Context'],
    waveMode: 'understand',
  },
  5: {
    index: '02 · THINK',
    title: 'Context. Memory. Intelligence.',
    statement: 'Gemini-powered reasoning grounded in your Knowledge Base.',
    detail:
      'Pathways branch across stored policies and session history, returning verified answers with source citations.',
    tags: ['Gemini Orchestration', 'RAG Retrieval', 'Source Grounding'],
    waveMode: 'thinking',
  },
  6: {
    index: '03 · ACT',
    title: 'From intention to action.',
    statement: 'Deterministic appointments, tools, and MCP execution.',
    detail:
      'Directional streams converge into verified database operations with atomic slot protection and PIN verification.',
    tags: ['Appointments', 'MCP Tool Server', 'Verified Persistence'],
    waveMode: 'act',
  },
  7: {
    index: '04 · EVOLVE',
    title: 'Gets better with every interaction.',
    statement: 'Human-approved improvement proposals and safe rollback.',
    detail:
      'Recurring failure clusters are analyzed into regression-tested proposals that await explicit human approval.',
    tags: ['Failure Clusters', 'Regression Suite', 'Human Approval'],
    waveMode: 'evolve',
  },
};

function resolvePostGreetingScene(p: number): 'greeting' | FeatureScene {
  if (p < 0.22) return 'greeting';
  if (p < 0.4) return 4;
  if (p < 0.58) return 5;
  if (p < 0.76) return 6;
  if (p < 0.9) return 7;
  return 8;
}

export function LandingPage({
  isAuthenticated,
  resolvedTheme,
  onToggleTheme,
  onNavigate,
}: LandingPageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({ target: containerRef });

  const [awakeningPhase, setAwakeningPhase] =
    useState<AwakeningPhase>('waiting');
  const [initStepText, setInitStepText] = useState<
    'INITIALIZING FRIDAY' | 'SYSTEM ONLINE'
  >('INITIALIZING FRIDAY');
  const [heartbeatProgress, setHeartbeatProgress] = useState(0);
  const [muted, setMuted] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const [isSpeakingGreeting, setIsSpeakingGreeting] = useState(false);
  const [speechEnvelope, setSpeechEnvelope] = useState(0);
  const [activeScene, setActiveScene] = useState<'greeting' | FeatureScene>(
    'greeting',
  );
  const [scrollVal, setScrollVal] = useState(0);
  const [exiting, setExiting] = useState(false);

  const hasTriggeredAwakeningRef = useRef(false);
  const awakeningPhaseRef = useRef<AwakeningPhase>('waiting');
  awakeningPhaseRef.current = awakeningPhase;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const initRafRef = useRef<number>(0);
  const onlineTimerRef = useRef<number | null>(null);

  const ambientGlowOpacity = useTransform(
    scrollYProgress,
    [0, 0.25, 0.9],
    [0.15, 0.65, 0.85],
  );

  // Preload & decode heartbeat MP3s on mount; clean up RAF & timers on unmount
  useEffect(() => {
    heartbeatAudio.preload().catch(() => {});
    return () => {
      if (initRafRef.current) cancelAnimationFrame(initRafRef.current);
      if (onlineTimerRef.current) window.clearTimeout(onlineTimerRef.current);
    };
  }, []);

  const triggerAwakening = useCallback(
    (forceReplay = false) => {
      if (hasTriggeredAwakeningRef.current && !forceReplay) return;
      hasTriggeredAwakeningRef.current = true;

    if (initRafRef.current) cancelAnimationFrame(initRafRef.current);
    if (onlineTimerRef.current) window.clearTimeout(onlineTimerRef.current);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isMuted = mutedRef.current;
    prepareFemaleVoice();

    // Start audio non-blockingly so a pending AudioContext.resume() never stalls UI transitions
    heartbeatAudio.playInitializationSequence(isMuted).then((audioOk) => {
      setAudioBlocked(!isMuted && !audioOk);
    });

    if (prefersReduced) {
      setHeartbeatProgress(1);
      setInitStepText('SYSTEM ONLINE');
      setAwakeningPhase('greeting');
      setActiveScene('greeting');
      return;
    }

    setAwakeningPhase('initializing');
    setInitStepText('INITIALIZING FRIDAY');
    setHeartbeatProgress(0);

    if (window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    const start = performance.now();
    const duration = 3400;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setHeartbeatProgress(p);
      // 0..2.65s = speeding-up SFX; 2.65..3.4s = spatial single heartbeat impact + SYSTEM ONLINE
      if (p >= 0.78) {
        setInitStepText('SYSTEM ONLINE');
        setAwakeningPhase('online');
      }
      if (p < 1) {
        initRafRef.current = requestAnimationFrame(tick);
      } else {
        initRafRef.current = 0;
        onlineTimerRef.current = window.setTimeout(() => {
          awakeningPhaseRef.current = 'greeting';
          setAwakeningPhase('greeting');
          setActiveScene(resolvePostGreetingScene(scrollYProgress.get()));
        }, 320);
      }
    };

    initRafRef.current = requestAnimationFrame(tick);
  }, [scrollYProgress]);

  // Attach scroll & wheel listeners to the real scrolling element (document / window / scrollingElement)
  useEffect(() => {
    const scrollEl =
      document.scrollingElement || document.documentElement || document.body;

    const onScroll = () => {
      const top =
        window.scrollY ||
        document.documentElement.scrollTop ||
        document.body.scrollTop ||
        scrollEl.scrollTop ||
        0;
      if (top > 4 && !hasTriggeredAwakeningRef.current) {
        triggerAwakening(false);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 0 && !hasTriggeredAwakeningRef.current) {
        triggerAwakening(false);
      }
    };

    const onTouchMove = () => {
      if (!hasTriggeredAwakeningRef.current) {
        triggerAwakening(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === 'ArrowDown' ||
          e.key === 'PageDown' ||
          e.key === ' ' ||
          e.key === 'Enter') &&
        !hasTriggeredAwakeningRef.current
      ) {
        triggerAwakening(false);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [triggerAwakening]);

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    setScrollVal(latest);
    if (latest > 0.005 && !hasTriggeredAwakeningRef.current) {
      triggerAwakening(false);
    }
    if (awakeningPhaseRef.current === 'greeting') {
      setActiveScene(resolvePostGreetingScene(latest));
    }
  });

  const handleEnter = (target: AppRoute) => {
    setExiting(true);
    window.setTimeout(() => onNavigate(target), 240);
  };

  const isWaiting = awakeningPhase === 'waiting';

  // Active ParticleWave mode
  let waveMode: ParticleWaveMode = 'dormant';
  if (awakeningPhase === 'initializing' || awakeningPhase === 'online') {
    waveMode = 'initializing';
  } else if (awakeningPhase === 'greeting') {
    if (activeScene === 'greeting') {
      waveMode = isSpeakingGreeting ? 'speaking' : 'idle';
    } else if (activeScene === 4) {
      waveMode = CAPABILITY_SCENES[4].waveMode;
    } else if (activeScene === 5) {
      waveMode = CAPABILITY_SCENES[5].waveMode;
    } else if (activeScene === 6) {
      waveMode = CAPABILITY_SCENES[6].waveMode;
    } else if (activeScene === 7) {
      waveMode = CAPABILITY_SCENES[7].waveMode;
    } else {
      waveMode = 'complete';
    }
  }

  return (
    <div
      ref={containerRef}
      className={`relative ${
        isWaiting
          ? 'h-[200vh] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
          : 'h-[620vh] bg-[var(--bg-canvas)] text-[var(--text-primary)] graphite-grid'
      } transition-colors duration-500`}
    >
      {/* Top Scroll Progress Bar (hidden on initial minimal screen) */}
      {!isWaiting && (
        <motion.div
          style={{ scaleX: scrollYProgress }}
          className="fixed top-0 left-0 right-0 h-[2px] gradient-strawberry-eggplant origin-left z-50"
        />
      )}

      {/* Header (hidden on initial minimal screen) */}
      {!isWaiting && (
        <motion.header
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="fixed top-0 left-0 right-0 z-40 px-4 sm:px-8 h-16 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] backdrop-blur-md"
        >
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF5C8D]" />
            <span className="font-display text-sm font-bold tracking-[0.18em]">
              FRIDAY
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                const nextMuted = !muted;
                setMuted(nextMuted);
                if (!nextMuted) {
                  heartbeatAudio.unlock().then((ok) => {
                    if (ok) setAudioBlocked(false);
                  });
                }
              }}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[#FF5C8D] transition-colors cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#FF5C8D]" />
              )}
              <span className="hidden sm:inline">
                {muted ? 'Muted' : 'Sound'}
              </span>
            </button>

            <ThemeToggle
              resolvedTheme={resolvedTheme}
              onToggle={onToggleTheme}
              compact
            />

            <button
              type="button"
              onClick={() => handleEnter(isAuthenticated ? '/app' : '/login')}
              className="px-4 py-1.5 rounded-full text-xs font-semibold gradient-strawberry-eggplant text-white hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
            >
              {isAuthenticated ? 'Workspace' : 'Sign in'}
            </button>
          </div>
        </motion.header>
      )}

      {/* Exit Transition Overlay */}
      {exiting && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.24 }}
          className="fixed inset-0 z-50 bg-[var(--bg-canvas)]"
        />
      )}

      {/* Sticky Stage */}
      <div className="sticky top-0 h-screen overflow-hidden flex flex-col">
        {isWaiting ? (
          /* Initial Minimal Screen — "SCROLL TO START" + top-right ThemeToggle */
          <div className="relative flex-1 flex flex-col items-center justify-center px-6 text-center select-none">
            <div className="absolute top-4 right-4 sm:top-5 sm:right-8 z-40">
              <ThemeToggle
                resolvedTheme={resolvedTheme}
                onToggle={onToggleTheme}
                compact
              />
            </div>

            <motion.button
              type="button"
              onClick={() => triggerAwakening(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7 }}
              aria-label="Scroll to start FRIDAY initialization"
              className="flex flex-col items-center gap-5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5C8D] rounded-2xl p-4"
            >
              <span className="font-display text-xs sm:text-sm font-medium uppercase tracking-[0.38em] text-[var(--text-secondary)]">
                SCROLL TO START
              </span>
              <motion.span
                animate={{ y: [0, 7, 0] }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="text-[var(--text-muted)]"
              >
                <ArrowDown className="w-4 h-4" />
              </motion.span>
            </motion.button>
          </div>
        ) : (
          /* Post-Scroll 2-Region Non-Overlapping Composition */
          <div className="relative flex-1 pt-16 flex flex-col">
            <motion.div
              style={{ opacity: ambientGlowOpacity }}
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none ambient-backdrop"
            />

            <div className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-4 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* REGION A: Dedicated Particle Wave Region */}
              <div className="lg:col-span-7 h-[34vh] sm:h-[40vh] lg:h-[64vh] w-full rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/40 overflow-hidden">
                <ParticleWave
                  mode={waveMode}
                  resolvedTheme={resolvedTheme}
                  heartbeatProgress={heartbeatProgress}
                  audioLevel={isSpeakingGreeting ? speechEnvelope : 0}
                  scrollProgress={scrollVal}
                />
              </div>

              {/* REGION B: Dedicated Content / Liquid-Glass Greeting Card */}
              <div className="lg:col-span-5 flex flex-col justify-center min-h-[240px]">
                <AnimatePresence mode="wait">
                  {(awakeningPhase === 'initializing' ||
                    awakeningPhase === 'online') && (
                    <motion.div
                      key="phase-init"
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -12 }}
                      transition={{ duration: 0.3 }}
                      className="space-y-5"
                    >
                      <div className="inline-flex items-center gap-2.5 font-mono-tabular text-xs uppercase tracking-[0.26em] text-[#732553] dark:text-[#FF5C8D] font-semibold">
                        <span
                          className={`w-2.5 h-2.5 rounded-full bg-[#FF5C8D] ${
                            initStepText === 'SYSTEM ONLINE'
                              ? ''
                              : 'animate-ping'
                          }`}
                        />
                        <span>{initStepText}</span>
                      </div>

                      <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight">
                        {initStepText === 'SYSTEM ONLINE'
                          ? 'System calibrated.'
                          : 'Awakening intelligence...'}
                      </h2>

                      {audioBlocked && (
                        <button
                          type="button"
                          onClick={() => triggerAwakening(true)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[#FF5C8D] transition-colors cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5 text-[#FF5C8D]" />
                          <span>Tap to enable heartbeat audio</span>
                        </button>
                      )}
                    </motion.div>
                  )}

                  {awakeningPhase === 'greeting' &&
                    activeScene === 'greeting' && (
                      <motion.div
                        key="phase-greeting"
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -16 }}
                        transition={{ duration: 0.35 }}
                        className="space-y-4"
                      >
                        <VoiceGreeting
                          active
                          muted={muted}
                          onSpeakingChange={(speaking, level) => {
                            setIsSpeakingGreeting(speaking);
                            setSpeechEnvelope(level);
                          }}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                          <span className="font-mono-tabular text-[11px] uppercase tracking-[0.2em] text-[var(--text-muted)]">
                            Scroll to explore capabilities
                          </span>
                          <button
                            type="button"
                            onClick={() => triggerAwakening(true)}
                            className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[#FF5C8D] cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Replay awakening</span>
                          </button>
                        </div>
                      </motion.div>
                    )}

                  {awakeningPhase === 'greeting' &&
                    (activeScene === 4 ||
                      activeScene === 5 ||
                      activeScene === 6 ||
                      activeScene === 7) && (
                      <motion.div
                        key={`cap-${activeScene}`}
                        initial={{ opacity: 0, y: 18 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -16 }}
                        transition={{ duration: 0.35 }}
                        className="space-y-4"
                      >
                        <div className="font-mono-tabular text-xs uppercase tracking-[0.26em] text-[#732553] dark:text-[#FF5C8D] font-semibold">
                          {CAPABILITY_SCENES[activeScene].index}
                        </div>
                        <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.08]">
                          {CAPABILITY_SCENES[activeScene].title}
                        </h2>
                        <p className="text-base font-medium text-[var(--text-secondary)]">
                          {CAPABILITY_SCENES[activeScene].statement}
                        </p>
                        <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                          {CAPABILITY_SCENES[activeScene].detail}
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          {CAPABILITY_SCENES[activeScene].tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-3 py-1 rounded-full text-[11px] font-mono-tabular border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </motion.div>
                    )}

                  {awakeningPhase === 'greeting' && activeScene === 8 && (
                    <motion.div
                      key="phase-cta"
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -16 }}
                      transition={{ duration: 0.35 }}
                      className="space-y-6"
                    >
                      <div className="font-mono-tabular text-xs uppercase tracking-[0.26em] text-[#732553] dark:text-[#FF5C8D] font-semibold">
                        ENTER FRIDAY
                      </div>
                      <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08]">
                        Your world. One conversation away.
                      </h2>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleEnter(isAuthenticated ? '/app' : '/login')
                          }
                          className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold gradient-strawberry-eggplant text-white shadow-lg shadow-[#FF5C8D]/25 hover:opacity-95 transition-opacity cursor-pointer"
                        >
                          <span>Enter FRIDAY</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                        {!isAuthenticated && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleEnter('/login')}
                              className="px-5 py-3 rounded-full text-sm font-medium border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[#FF5C8D] transition-colors cursor-pointer"
                            >
                              Sign in
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEnter('/signup')}
                              className="px-5 py-3 rounded-full text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                            >
                              Create account
                            </button>
                          </>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
