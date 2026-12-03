import { motion } from 'motion/react';
import { AlertTriangle, Lock, RefreshCw, Sparkles, WifiOff } from 'lucide-react';

interface LoadingSkeletonProps {
  rows?: number;
  className?: string;
}

export function LoadingSkeleton({
  rows = 4,
  className = '',
}: LoadingSkeletonProps) {
  return (
    <div
      className={`space-y-3 ${className}`}
      aria-busy="true"
      aria-label="Loading data"
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <motion.div
          key={idx}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: idx * 0.04 }}
          className="liquid-glass rounded-xl px-5 py-4 flex items-center justify-between gap-4"
        >
          <div className="space-y-2 flex-1">
            <div className="h-3.5 w-44 rounded friday-shimmer" />
            <div className="h-3 w-72 max-w-full rounded friday-shimmer" />
          </div>
          <div className="h-3.5 w-20 rounded friday-shimmer shrink-0" />
        </motion.div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyStateView({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="liquid-glass rounded-2xl p-8 sm:p-10 text-center max-w-lg mx-auto my-6">
      <div className="w-11 h-11 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center mx-auto mb-4 border border-cyan-500/20">
        <Sparkles className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400 transition-colors cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorStateView({
  title = 'Unable to load data',
  message,
  onRetry,
}: ErrorStateProps) {
  const isOffline =
    message.toLowerCase().includes('unreachable') ||
    message.toLowerCase().includes('network') ||
    message.toLowerCase().includes('timed out');

  return (
    <div className="liquid-glass rounded-2xl p-8 text-center max-w-lg mx-auto my-6 border border-amber-500/30">
      <div className="w-11 h-11 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4 border border-amber-500/20">
        {isOffline ? (
          <WifiOff className="w-5 h-5" />
        ) : (
          <AlertTriangle className="w-5 h-5" />
        )}
      </div>
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        {isOffline ? 'Backend Service Unavailable' : title}
      </h3>
      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border border-slate-300 dark:border-white/15 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

interface AuthRequiredViewProps {
  title?: string;
  description?: string;
  onSignIn: () => void;
}

export function AuthRequiredView({
  title = 'Sign in required',
  description = 'Sign in to your FRIDAY account to access your live workspace data.',
  onSignIn,
}: AuthRequiredViewProps) {
  return (
    <div className="liquid-glass rounded-2xl p-8 sm:p-10 text-center max-w-lg mx-auto my-8">
      <div className="w-11 h-11 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center mx-auto mb-4 border border-cyan-500/20">
        <Lock className="w-5 h-5" />
      </div>
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        {title}
      </h3>
      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
        {description}
      </p>
      <button
        type="button"
        onClick={onSignIn}
        className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400 transition-colors cursor-pointer"
      >
        <Lock className="w-3.5 h-3.5" />
        Sign In to FRIDAY
      </button>
    </div>
  );
}
