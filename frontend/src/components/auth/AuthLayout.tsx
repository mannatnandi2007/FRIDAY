import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import type { AppRoute } from '../../hooks/useRouter';
import { FridayCore } from '../cinematic/FridayCore';
import { ThemeToggle } from '../ThemeToggle';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  onNavigate: (route: AppRoute) => void;
  children: ReactNode;
}

export function AuthLayout({
  title,
  subtitle,
  resolvedTheme,
  onToggleTheme,
  onNavigate,
  children,
}: AuthLayoutProps) {
  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] graphite-grid ambient-backdrop transition-colors duration-300 flex flex-col items-center justify-center px-4 py-12 overflow-hidden">
      {/* Subtle Ambient AI Core in Background */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-25 dark:opacity-30 pointer-events-none"
        aria-hidden="true"
      >
        <FridayCore size="lg" />
      </div>

      {/* Top Navigation & Theme Toggle */}
      <div className="fixed top-5 left-5 right-5 z-20 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--border-hairline)] bg-[var(--bg-surface)] backdrop-blur-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Overview</span>
        </button>

        <ThemeToggle
          resolvedTheme={resolvedTheme}
          onToggle={onToggleTheme}
          compact
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 w-full max-w-md liquid-glass rounded-2xl p-6 sm:p-8 space-y-6"
      >
        <div className="space-y-1.5 text-center">
          <div className="font-mono-tabular text-[11px] uppercase tracking-[0.25em] text-blue-600 dark:text-cyan-400">
            FRIDAY SYSTEM ACCESS
          </div>
          <h1 className="font-display text-2xl font-bold">{title}</h1>
          <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>
        </div>

        {children}
      </motion.div>
    </div>
  );
}
