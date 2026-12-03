import { motion } from 'motion/react';
import {
  ArrowRight,
  Brain,
  Calendar,
  Cpu,
  MessageSquare,
  Mic,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import {
  FridayCore,
  type CoreVisualState,
} from '../components/cinematic/FridayCore';
import { ThemeToggle } from '../components/ThemeToggle';
import type { AppRoute } from '../hooks/useRouter';

interface LandingPageProps {
  isAuthenticated: boolean;
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
}

const PREVIEW_SCENARIOS: Array<{
  id: string;
  label: string;
  prompt: string;
  reply: string;
}> = [
  {
    id: 'schedule',
    label: 'Book Appointment',
    prompt: '“FRIDAY, kal 4 PM Dr. Sharma ke saath slot check karo.”',
    reply:
      '16:00 tomorrow is open. Ready to confirm once you sign in to your workspace.',
  },
  {
    id: 'knowledge',
    label: 'Knowledge Lookup',
    prompt: '“What is our clinic rescheduling policy?”',
    reply:
      'Retrieves verified policy documents from your Knowledge Base with source citations.',
  },
  {
    id: 'evolution',
    label: 'Evolution Lab',
    prompt: '“Review recent scheduling failure clusters.”',
    reply:
      'Clusters recurring failures, runs regression tests, and awaits your explicit approval.',
  },
];

export function LandingPage({
  isAuthenticated,
  resolvedTheme,
  onToggleTheme,
  onNavigate,
}: LandingPageProps) {
  const [heroState, setHeroState] = useState<CoreVisualState>('idle');
  const [activeCapability, setActiveCapability] = useState<
    'understand' | 'think' | 'act'
  >('understand');
  const [previewState, setPreviewState] = useState<CoreVisualState>('idle');
  const [activeScenario, setActiveScenario] = useState(PREVIEW_SCENARIOS[0]);
  const [exiting, setExiting] = useState(false);

  const transitionTo = (target: AppRoute) => {
    setExiting(true);
    window.setTimeout(() => {
      onNavigate(target);
    }, 260);
  };

  const runPreviewScenario = (scenario: (typeof PREVIEW_SCENARIOS)[number]) => {
    setActiveScenario(scenario);
    setPreviewState('listening');
    window.setTimeout(() => setPreviewState('thinking'), 650);
    window.setTimeout(() => setPreviewState('speaking'), 1350);
    window.setTimeout(() => setPreviewState('idle'), 2800);
  };

  const cycleHeroOrb = () => {
    const order: CoreVisualState[] = ['idle', 'listening', 'thinking', 'speaking'];
    const next = order[(order.indexOf(heroState) + 1) % order.length];
    setHeroState(next);
  };

  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] graphite-grid ambient-backdrop transition-colors duration-300 overflow-x-hidden">
      {/* Exit Transition Overlay */}
      {exiting && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-50 bg-[var(--bg-canvas)] flex items-center justify-center"
        >
          <FridayCore size="sm" state="thinking" />
        </motion.div>
      )}

      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600/10 dark:bg-cyan-500/12 border border-blue-600/25 dark:border-cyan-400/30 flex items-center justify-center text-blue-700 dark:text-cyan-300">
              <Cpu className="w-4 h-4" />
            </div>
            <span className="font-display text-base font-bold tracking-tight">
              FRIDAY
            </span>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle
              resolvedTheme={resolvedTheme}
              onToggle={onToggleTheme}
              compact
            />
            <button
              type="button"
              onClick={() =>
                transitionTo(isAuthenticated ? '/app' : '/login')
              }
              className="px-4 py-2 rounded-full text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500 dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isAuthenticated ? 'Command Center' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8">
        {/* SECTION 1 — FRIDAY Awakens */}
        <section className="py-16 sm:py-24 grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="col-span-4 md:col-span-8 lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-medium border border-blue-600/20 dark:border-cyan-400/25 bg-blue-600/[0.06] dark:bg-cyan-400/[0.08] text-blue-700 dark:text-cyan-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Voice-First AI Command Center</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08]">
              Meet FRIDAY.
              <span className="block text-blue-600 dark:text-cyan-400 mt-1">
                Calm, connected intelligence.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-xl leading-relaxed">
              A personal AI assistant that understands English and Hinglish,
              retrieves verified knowledge, and executes deterministic
              workflows when you ask.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  transitionTo(isAuthenticated ? '/app' : '/login')
                }
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold bg-blue-600 text-white hover:bg-blue-500 dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300 shadow-lg shadow-blue-600/20 dark:shadow-cyan-500/20 transition-all cursor-pointer"
              >
                <span>Experience FRIDAY</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  document
                    .getElementById('capabilities')
                    ?.scrollIntoView({ behavior: 'smooth' })
                }
                className="px-6 py-3 rounded-full text-sm font-medium border border-[var(--border-strong)] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                Explore capabilities
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="col-span-4 md:col-span-8 lg:col-span-5 flex flex-col items-center justify-center space-y-3"
          >
            <FridayCore
              size="lg"
              state={heroState}
              interactive
              onClick={cycleHeroOrb}
              label={`FRIDAY AI Orb (${heroState}). Click to cycle preview state.`}
            />
            <span className="font-mono-tabular text-[11px] uppercase tracking-widest text-[var(--text-muted)]">
              Preview State: {heroState} · Tap orb
            </span>
          </motion.div>
        </section>

        {/* SECTION 2 — Intelligence in Action (12-Column Interactive Bento Grid) */}
        <section
          id="capabilities"
          className="py-14 sm:py-20 border-t border-[var(--border-hairline)] space-y-8"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4 }}
            className="max-w-2xl space-y-2"
          >
            <span className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-blue-600 dark:text-cyan-400">
              Intelligence in Action
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight">
              Built to understand, reason, and act.
            </h2>
          </motion.div>

          <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-5">
            {/* Understand */}
            <motion.button
              type="button"
              onClick={() => setActiveCapability('understand')}
              whileHover={{ y: -2 }}
              className={`col-span-4 md:col-span-4 lg:col-span-5 text-left liquid-glass rounded-2xl p-6 space-y-4 transition-all cursor-pointer ${
                activeCapability === 'understand'
                  ? 'border-blue-500/50 dark:border-cyan-400/50'
                  : ''
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-blue-600/10 dark:bg-cyan-400/12 text-blue-600 dark:text-cyan-300 flex items-center justify-center">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold">
                  Understand
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Conversational AI with natural English, Hindi, and Hinglish
                  comprehension and persistent multi-turn session context.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['English', 'Hindi', 'Hinglish'].map((lang) => (
                  <span
                    key={lang}
                    className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                  >
                    {lang}
                  </span>
                ))}
              </div>
            </motion.button>

            {/* Think */}
            <motion.button
              type="button"
              onClick={() => setActiveCapability('think')}
              whileHover={{ y: -2 }}
              className={`col-span-4 md:col-span-4 lg:col-span-7 text-left liquid-glass rounded-2xl p-6 space-y-4 transition-all cursor-pointer ${
                activeCapability === 'think'
                  ? 'border-blue-500/50 dark:border-cyan-400/50'
                  : ''
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-blue-600/10 dark:bg-cyan-400/12 text-blue-600 dark:text-cyan-300 flex items-center justify-center">
                <Brain className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold">Think</h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Structured Gemini reasoning paired with MongoDB knowledge
                  retrieval—returning grounded source references without
                  fabricating answers.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs font-mono-tabular text-[var(--text-secondary)]">
                <div className="px-3 py-2 rounded-xl bg-[var(--bg-subtle)]">
                  Intent Routing
                </div>
                <div className="px-3 py-2 rounded-xl bg-[var(--bg-subtle)]">
                  RAG Grounding
                </div>
                <div className="px-3 py-2 rounded-xl bg-[var(--bg-subtle)]">
                  Safety Checks
                </div>
              </div>
            </motion.button>

            {/* Act */}
            <motion.button
              type="button"
              onClick={() => setActiveCapability('act')}
              whileHover={{ y: -2 }}
              className={`col-span-4 md:col-span-8 lg:col-span-12 text-left liquid-glass rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 transition-all cursor-pointer ${
                activeCapability === 'act'
                  ? 'border-blue-500/50 dark:border-cyan-400/50'
                  : ''
              }`}
            >
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-blue-600 dark:text-cyan-300 text-xs font-semibold uppercase tracking-wider">
                  <Wrench className="w-4 h-4" />
                  <span>Act</span>
                </div>
                <h3 className="font-display text-lg font-semibold">
                  Deterministic appointments, MCP tools & human-approved evolution
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                  Every booking, reschedule, cancellation, and escalation is
                  validated by deterministic backend services with atomic
                  duplicate-slot protection and explicit user confirmation.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-subtle)]">
                  <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
                  Appointments
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-subtle)]">
                  <Cpu className="w-3.5 h-3.5 text-blue-600 dark:text-cyan-400" />
                  MCP Tools
                </span>
              </div>
            </motion.button>
          </div>
        </section>

        {/* SECTION 3 — Experience FRIDAY (Interactive Voice Preview) */}
        <section className="py-14 sm:py-20 border-t border-[var(--border-hairline)]">
          <div className="liquid-glass rounded-3xl p-6 sm:p-10 grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-8 items-center">
            <div className="col-span-4 md:col-span-4 lg:col-span-5 flex flex-col items-center space-y-4">
              <FridayCore size="md" state={previewState} />
              {/* Lightweight CSS Waveform */}
              <div
                className="flex items-center justify-center gap-1 h-8"
                aria-hidden="true"
              >
                {Array.from({ length: 18 }).map((_, i) => (
                  <motion.span
                    key={i}
                    animate={
                      previewState === 'listening' ||
                      previewState === 'speaking'
                        ? {
                            height: [6, 10 + ((i * 7) % 20), 6],
                            opacity: [0.45, 0.95, 0.45],
                          }
                        : { height: 6, opacity: 0.35 }
                    }
                    transition={{
                      duration: 0.9,
                      repeat: Infinity,
                      delay: i * 0.04,
                    }}
                    className="w-1 rounded-full bg-blue-600 dark:bg-cyan-400"
                  />
                ))}
              </div>
            </div>

            <div className="col-span-4 md:col-span-4 lg:col-span-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tabular text-xs uppercase tracking-[0.2em] text-blue-600 dark:text-cyan-400">
                  Interactive UI Preview
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Sign in for live microphone & backend execution
                </span>
              </div>

              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                See how FRIDAY responds.
              </h2>

              <div className="flex flex-wrap gap-2">
                {PREVIEW_SCENARIOS.map((sc) => {
                  const active = activeScenario.id === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => runPreviewScenario(sc)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'border-blue-500 bg-blue-600/10 text-blue-700 dark:border-cyan-400 dark:bg-cyan-400/10 dark:text-cyan-300'
                          : 'border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      {sc.label}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-4 space-y-2 text-sm">
                <div className="font-medium">{activeScenario.prompt}</div>
                <div className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {activeScenario.reply}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 4 — Enter FRIDAY */}
        <section className="py-16 sm:py-24 border-t border-[var(--border-hairline)] text-center space-y-6">
          <p className="font-mono-tabular text-xs uppercase tracking-[0.22em] text-blue-600 dark:text-cyan-400">
            Ready when you are
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight">
            Step into FRIDAY.
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-md mx-auto">
            Sign in to access your Command Center, appointments, knowledge base,
            and live voice workflows.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() =>
                transitionTo(isAuthenticated ? '/app' : '/login')
              }
              className="inline-flex items-center gap-2 px-7 py-3 rounded-full text-sm font-semibold bg-blue-600 text-white hover:bg-blue-500 dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300 transition-colors cursor-pointer"
            >
              <span>
                {isAuthenticated ? 'Open Command Center' : 'Sign In'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => transitionTo('/signup')}
                className="px-7 py-3 rounded-full text-sm font-medium border border-[var(--border-strong)] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                Create Account
              </button>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
