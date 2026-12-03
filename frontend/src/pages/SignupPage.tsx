import { Eye, EyeOff, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AuthLayout } from '../components/auth/AuthLayout';
import type { AppRoute } from '../hooks/useRouter';
import { authApi } from '../services/api/auth.api';
import type { AuthUserProfile, LanguagePreference } from '../types/friday';
import { heartbeatAudio } from '../utils/heartbeatAudio';
import { prepareFemaleVoice } from '../utils/voiceConfiguration';

interface SignupPageProps {
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  onNavigate: (route: AppRoute) => void;
  onAuthenticated: (user: AuthUserProfile) => void;
}

function getPasswordStrength(pw: string): {
  label: string;
  score: number;
  colorClass: string;
} {
  if (!pw) return { label: '', score: 0, colorClass: 'bg-slate-400' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { label: 'Weak', score: 1, colorClass: 'bg-rose-500' };
  if (score === 2) return { label: 'Fair', score: 2, colorClass: 'bg-amber-500' };
  if (score === 3) return { label: 'Good', score: 3, colorClass: 'bg-blue-500' };
  return { label: 'Strong', score: 4, colorClass: 'bg-emerald-500' };
}

export function SignupPage({
  resolvedTheme,
  onToggleTheme,
  onNavigate,
  onAuthenticated,
}: SignupPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pin, setPin] = useState('');
  const [preferredLanguage, setPreferredLanguage] =
    useState<LanguagePreference>('Hinglish');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!/^\d{4,8}$/.test(pin)) {
      setError('Security PIN must be 4 to 8 digits.');
      return;
    }

    setSubmitting(true);
    // Unlock audio & prepare female voice during the synchronous user submit gesture
    heartbeatAudio.unlock().catch(() => {});
    prepareFemaleVoice().catch(() => {});
    try {
      const user = await authApi.register({
        name: name.trim(),
        email: email.trim(),
        phone: '',
        password,
        pin,
        preferred_language: preferredLanguage,
      });
      onAuthenticated(user);
      onNavigate('/app');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Initialize Account"
      subtitle="Create your FRIDAY profile to unlock voice orchestration."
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

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label
            htmlFor="signup-name"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
          >
            Full Name
          </label>
          <input
            id="signup-name"
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Aarav Sharma"
            className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-cyan-400/50"
          />
        </div>

        <div>
          <label
            htmlFor="signup-email"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
          >
            Email
          </label>
          <input
            id="signup-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-cyan-400/50"
          />
        </div>

        <div>
          <label
            htmlFor="signup-password"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full pl-3.5 pr-10 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-cyan-400/50"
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
          {password && (
            <div className="mt-1.5 flex items-center gap-2">
              <div className="flex-1 grid grid-cols-4 gap-1 h-1">
                {[1, 2, 3, 4].map((step) => (
                  <span
                    key={step}
                    className={`rounded-full ${
                      step <= strength.score
                        ? strength.colorClass
                        : 'bg-slate-300 dark:bg-white/10'
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                {strength.label}
              </span>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="signup-confirm"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
          >
            Confirm Password
          </label>
          <input
            id="signup-confirm"
            type={showPassword ? 'text' : 'password'}
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-cyan-400/50"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="signup-pin"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
            >
              Security PIN (4–8 digits)
            </label>
            <input
              id="signup-pin"
              type="password"
              required
              pattern="\d{4,8}"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="1234"
              className="w-full px-3.5 py-2 rounded-xl text-sm bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-cyan-400/50"
            />
          </div>
          <div>
            <label
              htmlFor="signup-lang"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
            >
              Language
            </label>
            <select
              id="signup-lang"
              value={preferredLanguage}
              onChange={(e) =>
                setPreferredLanguage(e.target.value as LanguagePreference)
              }
              className="w-full px-3 py-2 rounded-xl text-sm bg-[var(--bg-surface-solid)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/40 dark:focus:ring-cyan-400/50"
            >
              <option value="Hinglish">Hinglish</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi</option>
              <option value="Auto-Detect">Auto-Detect</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-500 dark:bg-cyan-400 dark:text-slate-950 dark:hover:bg-cyan-300 transition-colors cursor-pointer disabled:opacity-50 mt-2"
        >
          <UserPlus className="w-4 h-4" />
          <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
        </button>
      </form>

      <div className="text-center text-xs text-[var(--text-secondary)] pt-3 border-t border-[var(--border-hairline)]">
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => onNavigate('/login')}
          className="text-blue-600 dark:text-cyan-300 hover:underline font-medium cursor-pointer"
        >
          Sign in
        </button>
      </div>
    </AuthLayout>
  );
}
