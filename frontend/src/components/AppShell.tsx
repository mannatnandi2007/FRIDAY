import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  BookOpen,
  Calendar,
  Cpu,
  FlaskConical,
  History,
  LogOut,
  Menu,
  Radio,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type {
  AuthUserProfile,
  BackendHealthStatus,
  NavPageId,
} from '../types/friday';
import { ThemeToggle } from './ThemeToggle';

interface AppShellProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  health: BackendHealthStatus | null;
  healthError: boolean;
  authUser: AuthUserProfile | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavPageId;
  label: string;
  icon: typeof Radio;
}> = [
  { id: 'command', label: 'Command Center', icon: Radio },
  { id: 'appointments', label: 'Appointments', icon: Calendar },
  { id: 'history', label: 'Conversation History', icon: History },
  { id: 'intelligence', label: 'Intelligence', icon: Activity },
  { id: 'evolution', label: 'Evolution Lab', icon: FlaskConical },
  { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  activePage,
  onNavigate,
  resolvedTheme,
  onToggleTheme,
  health,
  healthError,
  authUser,
  onOpenAuth,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];

  const handleSelectPage = (page: NavPageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const serviceStatusLabel = healthError
    ? 'Offline'
    : !health
      ? 'Checking'
      : health.status === 'healthy'
        ? 'Online'
        : 'Degraded';

  const serviceDotClass = healthError
    ? 'bg-rose-500'
    : !health
      ? 'bg-slate-400 animate-pulse'
      : health.status === 'healthy'
        ? 'bg-emerald-500'
        : 'bg-amber-500';

  const renderNavItems = (prefix: string) =>
    NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      const isActive = item.id === activePage;
      return (
        <button
          key={`${prefix}-${item.id}`}
          type="button"
          onClick={() => handleSelectPage(item.id)}
          aria-current={isActive ? 'page' : undefined}
          className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left cursor-pointer ${
            isActive
              ? 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 border border-cyan-500/25'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/50 dark:hover:bg-white/[0.04] border border-transparent'
          }`}
        >
          <Icon className="w-4 h-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </button>
      );
    });

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)] graphite-grid ambient-backdrop transition-colors duration-200">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-200/80 dark:border-white/[0.08] bg-white/75 dark:bg-[#0c0f15]/85 backdrop-blur-xl">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div className="w-8 h-8 rounded-lg bg-cyan-500/12 border border-cyan-500/30 flex items-center justify-center text-cyan-600 dark:text-cyan-400">
            <Cpu className="w-4 h-4" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            FRIDAY
          </span>
        </div>

        <nav
          className="flex-1 px-3 py-5 space-y-1"
          aria-label="Primary navigation"
        >
          {renderNavItems('desktop')}
        </nav>

        <div className="p-4 border-t border-slate-200/80 dark:border-white/[0.08] text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">
              System Status
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200">
              <span className={`w-2 h-2 rounded-full ${serviceDotClass}`} />
              {serviceStatusLabel}
            </span>
          </div>
          {health && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Database</span>
              <span>{health.database.connected ? 'Connected' : 'Disconnected'}</span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-72 max-w-[82vw] h-full flex flex-col bg-white dark:bg-[#0d1017] border-r border-slate-200 dark:border-white/10"
            >
              <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-white/10">
                <div className="flex items-center gap-2.5">
                  <Cpu className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  <span className="font-display text-base font-bold">
                    FRIDAY
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav
                className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
                aria-label="Mobile navigation"
              >
                {renderNavItems('mobile')}
              </nav>
              <div className="p-4 border-t border-slate-200 dark:border-white/10 text-xs flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  System Status
                </span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className={`w-2 h-2 rounded-full ${serviceDotClass}`} />
                  {serviceStatusLabel}
                </span>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 sticky top-0 z-30 px-4 sm:px-8 flex items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-[#090b0f]/80 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap hidden sm:inline">
                FRIDAY
              </span>
              <span
                aria-hidden="true"
                className="text-slate-400 dark:text-slate-600 hidden sm:inline"
              >
                /
              </span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-white truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {authUser ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-cyan-500/25 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200">
                  <User className="w-3.5 h-3.5" />
                  {authUser.name}
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-white/10 bg-white dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Sign In</span>
              </button>
            )}

            <ThemeToggle
              resolvedTheme={resolvedTheme}
              onToggle={onToggleTheme}
            />
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
