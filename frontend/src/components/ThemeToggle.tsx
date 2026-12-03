import { motion } from 'motion/react';
import { Moon, Sun } from 'lucide-react';
import type { MouseEvent } from 'react';

interface ThemeToggleProps {
  resolvedTheme: 'dark' | 'light';
  onToggle: (origin?: { x: number; y: number }) => void;
  compact?: boolean;
}

export function ThemeToggle({
  resolvedTheme,
  onToggle,
  compact = false,
}: ThemeToggleProps) {
  const isDark = resolvedTheme === 'dark';

  const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    onToggle({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      onClick={handleClick}
      className="group relative inline-flex items-center gap-2 rounded-full p-1 border border-[var(--border-strong)] bg-[var(--bg-surface)] backdrop-blur-md hover:border-[#FF5C8D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5C8D] transition-colors cursor-pointer"
    >
      <div className="relative flex items-center w-12 h-6 rounded-full bg-[var(--bg-subtle)] p-0.5 transition-colors">
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          className={`w-5 h-5 rounded-full flex items-center justify-center shadow-sm ${
            isDark
              ? 'translate-x-6 gradient-strawberry-eggplant text-white'
              : 'translate-x-0 bg-[#142030] text-[#E9D8C8]'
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
        <span className="pr-2.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
          {isDark ? 'Dark' : 'Light'}
        </span>
      )}
    </button>
  );
}
