import { motion } from 'motion/react';

export type CoreVisualState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface FridayCoreProps {
  size?: 'sm' | 'md' | 'lg';
  state?: CoreVisualState;
  interactive?: boolean;
  onClick?: () => void;
  label?: string;
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-36 h-36',
  md: 'w-56 h-56 sm:w-64 sm:h-64',
  lg: 'w-64 h-64 sm:w-80 sm:h-80',
};

export function FridayCore({
  size = 'lg',
  state = 'idle',
  interactive = false,
  onClick,
  label,
  className = '',
}: FridayCoreProps) {
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isSpeaking = state === 'speaking';

  const outerSpeed = isThinking ? 9 : isSpeaking ? 14 : isListening ? 18 : 28;
  const midSpeed = isThinking ? 7 : isSpeaking ? 11 : 19;

  const content = (
    <>
      {/* Ambient Halo (Royal Blue + Soft Cyan in Dark, Soft Blue Shadow in Light) */}
      <motion.div
        animate={{
          scale: isSpeaking
            ? [1, 1.14, 1]
            : isListening
              ? [1, 1.09, 1]
              : [0.96, 1.04, 0.96],
          opacity: isListening || isSpeaking ? [0.55, 0.85, 0.55] : [0.35, 0.55, 0.35],
        }}
        transition={{
          duration: isSpeaking ? 1.6 : isListening ? 2.1 : 4.6,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="absolute inset-5 rounded-full bg-gradient-to-tr from-blue-500/20 via-cyan-400/18 to-sky-300/10 dark:from-blue-600/28 dark:via-cyan-400/18 dark:to-transparent blur-2xl pointer-events-none"
      />

      {/* Subtle Energy Pulse Ring */}
      <motion.div
        animate={{
          scale: isListening || isSpeaking ? [0.85, 1.28] : [0.9, 1.22],
          opacity: isListening || isSpeaking ? [0.55, 0] : [0.28, 0],
        }}
        transition={{
          duration: isSpeaking ? 1.8 : 3.2,
          repeat: Infinity,
          ease: 'easeOut',
        }}
        className="absolute inset-9 rounded-full border border-blue-500/35 dark:border-cyan-400/35 pointer-events-none"
      />

      {/* Outer Calibration Ring */}
      <motion.svg
        viewBox="0 0 280 280"
        className="absolute inset-0 w-full h-full pointer-events-none"
        animate={{ rotate: 360 }}
        transition={{ duration: outerSpeed, repeat: Infinity, ease: 'linear' }}
      >
        <defs>
          <linearGradient id="core-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#22d3ee" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.7" />
          </linearGradient>
        </defs>
        <circle
          cx="140"
          cy="140"
          r="128"
          fill="none"
          stroke="url(#core-ring-grad)"
          strokeWidth="1.2"
          strokeDasharray="14 10 3 10"
        />
        <circle
          cx="140"
          cy="12"
          r="3"
          className="fill-blue-600 dark:fill-cyan-300"
        />
      </motion.svg>

      {/* Mid Counter-Rotating Ring */}
      <motion.svg
        viewBox="0 0 280 280"
        className="absolute inset-0 w-full h-full pointer-events-none"
        animate={{ rotate: -360 }}
        transition={{ duration: midSpeed, repeat: Infinity, ease: 'linear' }}
      >
        <circle
          cx="140"
          cy="140"
          r="102"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeDasharray="52 24 14 24"
          className="text-blue-600/40 dark:text-cyan-400/45"
        />
      </motion.svg>

      {/* Inner Precision Arc */}
      <motion.svg
        viewBox="0 0 280 280"
        className="absolute inset-0 w-full h-full pointer-events-none"
        animate={{ rotate: 360 }}
        transition={{ duration: isThinking ? 5 : 13, repeat: Infinity, ease: 'linear' }}
      >
        <circle
          cx="140"
          cy="140"
          r="76"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="24 42"
          className="text-cyan-600/50 dark:text-blue-400/55"
        />
      </motion.svg>

      {/* Dual-Theme Glass Orb Sphere */}
      <motion.div
        animate={{
          scale: isSpeaking
            ? [1, 1.07, 1]
            : isListening
              ? [1, 1.05, 1]
              : [1, 1.025, 1],
        }}
        transition={{
          duration: isSpeaking ? 1.2 : isListening ? 1.8 : 3.6,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-full flex items-center justify-center border border-blue-500/35 dark:border-cyan-400/45 bg-gradient-to-br from-white via-blue-50/95 to-sky-100/90 dark:from-[#0f1c38] dark:via-[#0a1224] dark:to-[#070b14] shadow-[0_16px_42px_-8px_rgba(29,78,216,0.28),inset_0_2px_10px_rgba(255,255,255,0.9)] dark:shadow-[0_0_48px_rgba(37,99,235,0.34),inset_0_1px_12px_rgba(34,211,238,0.18)] transition-all duration-300"
      >
        {/* Top Specular Glass Reflection */}
        <div
          aria-hidden="true"
          className="absolute top-2.5 left-1/2 -translate-x-1/2 w-16 h-6 rounded-full bg-gradient-to-b from-white/85 to-transparent dark:from-white/15 pointer-events-none"
        />

        {/* Inner Fluid Energy Core */}
        <div className="w-14 h-14 rounded-full border border-blue-500/25 dark:border-cyan-300/30 bg-gradient-to-tr from-blue-600/12 via-cyan-400/15 to-white/70 dark:from-blue-500/25 dark:via-cyan-400/15 dark:to-white/5 flex items-center justify-center shadow-inner">
          <motion.div
            animate={{
              scale: isThinking ? [0.9, 1.25, 0.9] : [1, 1.15, 1],
            }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="w-4 h-4 rounded-full bg-gradient-to-tr from-blue-600 to-cyan-400 dark:from-blue-400 dark:to-cyan-300 shadow-[0_0_14px_rgba(37,99,235,0.65)] dark:shadow-[0_0_18px_rgba(34,211,238,0.95)]"
          />
        </div>
      </motion.div>

      {label && <span className="sr-only">{label}</span>}
    </>
  );

  if (interactive) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label || 'FRIDAY interactive AI orb'}
        className={`relative flex items-center justify-center select-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:focus-visible:ring-cyan-400 cursor-pointer ${SIZE_MAP[size]} ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center select-none ${SIZE_MAP[size]} ${className}`}
      aria-hidden={!label}
    >
      {content}
    </div>
  );
}
