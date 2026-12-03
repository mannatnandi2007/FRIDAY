import { motion } from 'motion/react';
import { Moon, Sun } from 'lucide-react';

interface ThemeToggleProps {
  resolvedTheme: 'dark' | 'light';
  onToggle: () => void;
  compact?: boolean;
}

export function ThemeToggle({
  resolvedTheme,
  onToggle,
  compact = false,
}: ThemeToggleProps) {
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      onClick={onToggle}
      className="group relative inline-flex items-center gap-2 rounded-full p-1 border border-slate-300/80 dark:border-white/15 bg-white/85 dark:bg-[#101624]/85 backdrop-blur-md shadow-xs hover:border-blue-500/50 dark:hover:border-cyan-400/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:focus-visible:ring-cyan-400 transition-colors cursor-pointer"
    >
      <div className="relative flex items-center w-12 h-6 rounded-full bg-slate-200/80 dark:bg-white/[0.08] p-0.5 transition-colors">
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className={`w-5 h-5 rounded-full flex items-center justify-center shadow-sm ${
            isDark
              ? 'translate-x-6 bg-gradient-to-tr from-blue-600 to-cyan-400 text-white'
              : 'translate-x-0 bg-white text-amber-500'
          }`}
        >
          {isDark ? (
            <Moon className="w-3 h-3" />
          ) : (
            <Sun className="w-3 h-3" />
          )}
        </motion.div>
      </div>
      {!compact && (
        <span className="pr-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
          {isDark ? 'Dark' : 'Light'}
        </span>
      )}
    </button>
  );
}
