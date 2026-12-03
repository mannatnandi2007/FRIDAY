import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import type { OrbState } from '../types/friday';

interface FridayOrbProps {
  state: OrbState;
  audioLevel: number; // 0 to 1
  onClick?: () => void;
  disabled?: boolean;
}

const STATE_LABEL: Record<OrbState, string> = {
  idle: 'Standby',
  listening: 'Listening',
  processing: 'Processing',
  speaking: 'Speaking',
  action_required: 'Action Required',
  error: 'Input Error',
};

export function FridayOrb({
  state,
  audioLevel,
  onClick,
  disabled = false,
}: FridayOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  const levelRef = useRef(audioLevel);

  stateRef.current = state;
  levelRef.current = audioLevel;

  // Subtle ambient orbital particles around the central core
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 320;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const particles = Array.from({ length: 34 }, (_, i) => {
      const angle = (i / 34) * Math.PI * 2;
      const radius = 84 + (i % 4) * 14;
      return {
        angle,
        baseRadius: radius,
        speed: (i % 2 === 0 ? 1 : -1) * (0.002 + (i % 5) * 0.0008),
        size: 1.1 + (i % 3) * 0.55,
        amber: i % 5 === 0,
      };
    });

    let rafId = 0;
    let tick = 0;

    const render = () => {
      tick += 0.03;
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;

      const currentState = stateRef.current;
      const level = levelRef.current;
      const speedMult =
        currentState === 'processing'
          ? 2.8
          : currentState === 'speaking'
            ? 1.9
            : currentState === 'listening'
              ? 1.4
              : 0.7;

      for (const p of particles) {
        p.angle += p.speed * speedMult;
        const radialBoost =
          currentState === 'listening' || currentState === 'speaking'
            ? level * 14 * Math.sin(tick * 2 + p.angle * 3)
            : Math.sin(tick + p.angle * 2) * 3;
        const r = p.baseRadius + radialBoost;
        const x = cx + Math.cos(p.angle) * r;
        const y = cy + Math.sin(p.angle) * r;

        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        if (currentState === 'error') {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.55)';
        } else if (p.amber || currentState === 'processing') {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.52)';
        } else {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.58)';
        }
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const dynamicScale =
    state === 'listening' || state === 'speaking'
      ? 1 + Math.min(audioLevel, 1) * 0.08
      : state === 'processing'
        ? 1.03
        : 1;

  const isAmberDominant =
    state === 'processing' || state === 'error' || state === 'action_required';

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={`FRIDAY voice orb (${STATE_LABEL[state]}). Click to toggle listening.`}
        className="relative w-[280px] h-[280px] sm:w-[310px] sm:h-[310px] flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer group"
      >
        {/* Particle Canvas */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        />

        {/* Ambient Outer Halo */}
        <motion.div
          animate={{
            scale: state === 'idle' ? [1, 1.04, 1] : dynamicScale,
            opacity: state === 'idle' ? 0.5 : 0.85,
          }}
          transition={{
            duration: state === 'idle' ? 4 : 0.16,
            repeat: state === 'idle' ? Infinity : 0,
            ease: 'easeInOut',
          }}
          className={`absolute w-56 h-56 rounded-full blur-2xl pointer-events-none ${
            isAmberDominant
              ? 'bg-amber-500/20 dark:bg-amber-400/20'
              : 'bg-cyan-500/20 dark:bg-cyan-400/22'
          }`}
        />

        {/* Outer Calibration Ring */}
        <motion.svg
          viewBox="0 0 240 240"
          className="absolute w-60 h-60 pointer-events-none"
          animate={{ rotate: 360 }}
          transition={{
            duration: state === 'processing' ? 6 : 24,
            repeat: Infinity,
            ease: 'linear',
          }}
        >
          <circle
            cx="120"
            cy="120"
            r="108"
            fill="none"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="10 8 2 8"
            className={
              isAmberDominant
                ? 'text-amber-500/45 dark:text-amber-400/45'
                : 'text-cyan-600/35 dark:text-cyan-400/40'
            }
          />
        </motion.svg>

        {/* Counter-Rotating Harmonic Ring */}
        <motion.svg
          viewBox="0 0 240 240"
          className="absolute w-48 h-48 pointer-events-none"
          animate={{ rotate: -360 }}
          transition={{
            duration: state === 'speaking' ? 7 : 18,
            repeat: Infinity,
            ease: 'linear',
          }}
        >
          <circle
            cx="120"
            cy="120"
            r="92"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="48 22 14 22"
            className={
              isAmberDominant
                ? 'text-amber-500/65 dark:text-amber-400/70'
                : 'text-cyan-600/60 dark:text-cyan-400/65'
            }
          />
        </motion.svg>

        {/* Core Sphere — Dual Theme (Pearl Light + Deep Navy Dark) */}
        <motion.div
          animate={{ scale: dynamicScale }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          className={`relative w-32 h-32 rounded-full flex flex-col items-center justify-center border transition-all duration-300 ${
            isAmberDominant
              ? 'border-amber-500/45 bg-gradient-to-br from-amber-50 via-white to-amber-100/80 dark:from-amber-500/18 dark:via-[#121622] dark:to-[#080b12] shadow-[0_14px_36px_-8px_rgba(217,119,6,0.26)] dark:shadow-[0_0_40px_rgba(245,158,11,0.22)]'
              : 'border-blue-500/35 dark:border-cyan-400/45 bg-gradient-to-br from-white via-blue-50/95 to-sky-100/85 dark:from-[#0f1c38] dark:via-[#0a1224] dark:to-[#070b14] shadow-[0_14px_38px_-6px_rgba(29,78,216,0.25),inset_0_2px_8px_rgba(255,255,255,0.9)] dark:shadow-[0_0_42px_rgba(37,99,235,0.3)]'
          } group-hover:border-blue-500/60 dark:group-hover:border-cyan-300/70`}
        >
          <div className="w-14 h-14 rounded-full border border-blue-500/20 dark:border-white/15 flex items-center justify-center bg-blue-500/[0.06] dark:bg-white/[0.04]">
            <div
              className={`w-4 h-4 rounded-full transition-transform ${
                isAmberDominant
                  ? 'bg-amber-500 dark:bg-amber-400 shadow-[0_0_14px_rgba(245,158,11,0.85)]'
                  : 'bg-gradient-to-tr from-blue-600 to-cyan-400 dark:from-blue-400 dark:to-cyan-300 shadow-[0_0_14px_rgba(37,99,235,0.65)] dark:shadow-[0_0_16px_rgba(34,211,238,0.95)]'
              } ${state !== 'idle' ? 'scale-110' : 'scale-100'}`}
            />
          </div>
          <span className="mt-2 font-display text-[11px] font-semibold tracking-wider text-slate-900 dark:text-slate-100">
            FRIDAY
          </span>
        </motion.div>
      </button>

      {/* Clean unboxed state caption below orb */}
      <div className="mt-1 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
        <span className="font-medium text-slate-900 dark:text-slate-100">
          {STATE_LABEL[state]}
        </span>
        <span aria-hidden="true" className="text-slate-400">
          ·
        </span>
        <span className="text-slate-500 dark:text-slate-400">
          {state === 'listening'
            ? 'Capturing audio stream'
            : state === 'processing'
              ? 'Routing command'
              : state === 'speaking'
                ? 'Synthesizing response'
                : state === 'action_required'
                  ? 'Confirmation or details needed'
                  : state === 'error'
                    ? 'Check mic or backend status'
                    : 'Click orb or microphone to speak'}
        </span>
      </div>
    </div>
  );
}
