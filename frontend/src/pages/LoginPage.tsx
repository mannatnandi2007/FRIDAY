import { Eye, EyeOff, Lock } from 'lucide-react';
import { useState } from 'react';
import { AuthLayout } from '../components/auth/AuthLayout';
import type { AppRoute } from '../hooks/useRouter';
import { authApi } from '../services/api/auth.api';
import type { AuthUserProfile } from '../types/friday';

interface LoginPageProps {
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  onNavigate: (route: AppRoute) => void;
  onAuthenticated: (user: AuthUserProfile) => void;
}

export function LoginPage({
  resolvedTheme,
  onToggleTheme,
  onNavigate,
  onAuthenticated,
}: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await authApi.login(email.trim(), password);
      onAuthenticated(user);
      onNavigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Authenticate to enter your FRIDAY Command Center."
      resolvedTheme={resolvedTheme}
      onToggleTheme={onToggleTheme}
      onNavigate={onNavigate}
    >
      {error && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Email
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-cyan-400/50"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full pl-3.5 pr-10 py-2.5 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-cyan-400/50"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-500 dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Lock className="w-4 h-4" />
          <span>{submitting ? 'Authenticating...' : 'Sign In'}</span>
        </button>
      </form>

      <div className="text-center text-xs text-[var(--text-secondary)] pt-3 border-t border-[var(--border-hairline)]">
        New to FRIDAY?{' '}
        <button
          type="button"
          onClick={() => onNavigate('/signup')}
          className="text-blue-600 dark:text-cyan-300 hover:underline font-medium cursor-pointer"
        >
          Create an account
        </button>
      </div>
    </AuthLayout>
  );
}
