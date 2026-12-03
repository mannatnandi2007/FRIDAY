import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  BookOpen,
  Calendar,
  ChevronLeft,
  Cpu,
  FlaskConical,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquarePlus,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { WakeWordStatus } from '../hooks/useWakeWord';
import type {
  AuthUserProfile,
  BackendHealthStatus,
  NavPageId,
} from '../types/friday';
import { ThemeToggle } from './ThemeToggle';
import { MicrophoneStatus } from './voice/MicrophoneStatus';
import {
  ACTIVE_INDICATOR_TRANSITION,
  DRAWER_VARIANTS,
  MODAL_BACKDROP_VARIANTS,
  NAV_LABEL_VARIANTS,
  SIDEBAR_SPRING,
  TOOLTIP_VARIANTS,
} from './motion/dashboardVariants';

const SIDEBAR_STORAGE_KEY = 'friday.sidebar_collapsed';

interface AppShellProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  resolvedTheme: 'dark' | 'light';
  onToggleTheme: (origin?: { x: number; y: number }) => void;
  health: BackendHealthStatus | null;
  healthError: boolean;
  authUser: AuthUserProfile | null;
  wakeWordEnabled: boolean;
  wakeWordStatus: WakeWordStatus;
  wakeWordError?: string | null;
  onToggleWakeWord: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  children: ReactNode;
}

interface NavItemConfig {
  id: NavPageId;
  label: string;
  icon: typeof LayoutDashboard;
}

const CONSUMER_NAV_GROUPS: Array<{
  id: string;
  heading: string;
  items: NavItemConfig[];
}> = [
  {
    id: 'assistant',
    heading: 'Assistant',
    items: [
      { id: 'command', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'chat', label: 'New Chat', icon: MessageSquarePlus },
      { id: 'history', label: 'Conversations', icon: History },
      { id: 'appointments', label: 'Appointments', icon: Calendar },
      { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
    ],
  },
  {
    id: 'preferences',
    heading: 'Account',
    items: [{ id: 'settings', label: 'Settings', icon: Settings }],
  },
];

const ADMIN_NAV_GROUP: {
  id: string;
  heading: string;
  items: NavItemConfig[];
} = {
  id: 'admin',
  heading: 'Developer & Admin',
  items: [
    { id: 'intelligence', label: 'Intelligence', icon: Activity },
    { id: 'evolution', label: 'Evolution Lab', icon: FlaskConical },
  ],
};

function readInitialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
    // Default to compact on tablet-sized screens when no preference is stored
    return window.innerWidth >= 768 && window.innerWidth < 1200;
  } catch {
    return false;
  }
}

function getInitials(name?: string | null): string {
  if (!name) return 'FR';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function AppShell({
  activePage,
  onNavigate,
  resolvedTheme,
  onToggleTheme,
  health,
  healthError,
  authUser,
  wakeWordEnabled,
  wakeWordStatus,
  wakeWordError,
  onToggleWakeWord,
  onOpenAuth,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    readInitialSidebarCollapsed(),
  );
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [profileTooltipOpen, setProfileTooltipOpen] = useState(false);

  const isAdmin = authUser?.role === 'admin';
  const navGroups = useMemo(
    () =>
      isAdmin ? [...CONSUMER_NAV_GROUPS, ADMIN_NAV_GROUP] : CONSUMER_NAV_GROUPS,
    [isAdmin],
  );
  const allNavItems = useMemo(
    () => navGroups.flatMap((group) => group.items),
    [navGroups],
  );

  const currentNav =
    allNavItems.find((n) => n.id === activePage) || allNavItems[0];

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Prevent background scrolling when mobile drawer is open
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleSelectPage = (page: NavPageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const serviceStatusLabel = healthError
    ? 'Offline'
    : !health
      ? 'Connecting...'
      : health.status === 'healthy'
        ? 'All Systems Ready'
        : 'Limited';

  const serviceDotClass = healthError
    ? 'bg-rose-500'
    : !health
      ? 'bg-[#85A3B2] animate-pulse'
      : health.status === 'healthy'
        ? 'bg-emerald-500'
        : 'bg-amber-500';

  const renderDesktopNav = () =>
    navGroups.map((group) => (
      <div key={group.id} className="space-y-1">
        <AnimatePresence initial={false} mode="wait">
          {!sidebarCollapsed ? (
            <motion.div
              key={`${group.id}-heading`}
              variants={NAV_LABEL_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="hidden"
              className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-muted)] select-none"
            >
              {group.heading}
            </motion.div>
          ) : (
            <div
              key={`${group.id}-divider`}
              aria-hidden="true"
              className="mx-3 my-2 h-px bg-[var(--border-hairline)]"
            />
          )}
        </AnimatePresence>

        {group.items.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activePage;
          const showTooltip = sidebarCollapsed && hoveredItemId === item.id;

          return (
            <div
              key={`desktop-${item.id}`}
              className="relative"
              onMouseEnter={() => setHoveredItemId(item.id)}
              onMouseLeave={() =>
                setHoveredItemId((curr) => (curr === item.id ? null : curr))
              }
            >
              <button
                type="button"
                onClick={() => handleSelectPage(item.id)}
                onFocus={() => setHoveredItemId(item.id)}
                onBlur={() =>
                  setHoveredItemId((curr) => (curr === item.id ? null : curr))
                }
                aria-current={isActive ? 'page' : undefined}
                aria-label={sidebarCollapsed ? item.label : undefined}
                className={`group relative w-full flex items-center ${
                  sidebarCollapsed
                    ? 'justify-center px-0 py-2.5'
                    : 'gap-3 px-3.5 py-2.5'
                } rounded-xl text-sm font-medium transition-colors duration-200 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5C8D] ${
                  isActive
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[#142030]/[0.05] dark:hover:bg-white/[0.05]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="friday-sidebar-active-indicator"
                    transition={ACTIVE_INDICATOR_TRANSITION}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#FF5C8D]/16 via-[#732553]/12 to-transparent border border-[#FF5C8D]/35 dark:border-[#FF5C8D]/30 shadow-xs"
                  />
                )}

                {isActive && (
                  <motion.span
                    layoutId="friday-sidebar-active-bar"
                    transition={ACTIVE_INDICATOR_TRANSITION}
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[#FF5C8D]"
                  />
                )}

                <motion.span
                  animate={{ scale: isActive ? 1.05 : 1 }}
                  whileHover={{ scale: 1.08 }}
                  transition={{ duration: 0.18 }}
                  className={`relative z-10 flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'text-[#732553] dark:text-[#FF5C8D]'
                      : 'text-current'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </motion.span>

                <AnimatePresence initial={false}>
                  {!sidebarCollapsed && (
                    <motion.span
                      variants={NAV_LABEL_VARIANTS}
                      initial="hidden"
                      animate="visible"
                      exit="hidden"
                      className="relative z-10 truncate whitespace-nowrap"
                    >
                      {item.label}
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>

              {/* Tooltip in collapsed mode */}
              <AnimatePresence>
                {showTooltip && (
                  <motion.div
                    role="tooltip"
                    variants={TOOLTIP_VARIANTS}
                    initial="hidden"
                    animate="visible"
                    exit="hidden"
                    className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border border-[var(--border-strong)] bg-[#142030] text-[#E9D8C8] dark:bg-[#1E3442] dark:text-[#FAF5EF] shadow-lg"
                  >
                    {item.label}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    ));

  const renderMobileNav = () =>
    navGroups.map((group) => (
      <div key={`mobile-group-${group.id}`} className="space-y-1">
        <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--text-muted)]">
          {group.heading}
        </div>
        {group.items.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activePage;
          return (
            <button
              key={`mobile-${item.id}`}
              type="button"
              onClick={() => handleSelectPage(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors duration-200 text-left cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-[#FF5C8D]/16 to-[#732553]/12 text-[var(--text-primary)] border border-[#FF5C8D]/35'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[#142030]/[0.05] dark:hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] shrink-0 ${
                  isActive ? 'text-[#732553] dark:text-[#FF5C8D]' : ''
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    ));

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)] graphite-grid ambient-backdrop transition-colors duration-300">
      {/* Desktop & Tablet Collapsible Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarCollapsed ? 80 : 264 }}
        transition={SIDEBAR_SPRING}
        data-collapsed={sidebarCollapsed ? 'true' : 'false'}
        className="hidden md:flex md:flex-col md:shrink-0 sticky top-0 h-screen z-30 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] backdrop-blur-xl select-none"
      >
        {/* Top Brand + Collapse/Expand Toggle */}
        <div
          className={`h-16 flex items-center border-b border-[var(--border-hairline)] ${
            sidebarCollapsed ? 'justify-between px-2.5' : 'justify-between px-4'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl gradient-strawberry-eggplant flex items-center justify-center text-white shadow-sm shadow-[#FF5C8D]/25 shrink-0">
              <Cpu className="w-4 h-4" />
            </div>
            <AnimatePresence initial={false}>
              {!sidebarCollapsed && (
                <motion.div
                  variants={NAV_LABEL_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  exit="hidden"
                  className="min-w-0"
                >
                  <span className="font-display text-sm font-bold tracking-[0.18em] text-[var(--text-primary)] whitespace-nowrap block">
                    FRIDAY
                  </span>
                  <span className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-[var(--text-muted)] block">
                    Voice OS
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-7 h-7 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)] hover:border-[#FF5C8D]/60 text-[var(--text-secondary)] hover:text-[#732553] dark:hover:text-[#FF5C8D] flex items-center justify-center transition-colors duration-200 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5C8D]"
          >
            <motion.span
              animate={{ rotate: sidebarCollapsed ? 180 : 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </motion.span>
          </button>
        </div>

        {/* Navigation Groups */}
        <nav
          className={`flex-1 py-4 space-y-3 overflow-y-auto overflow-x-visible ${
            sidebarCollapsed ? 'px-2.5' : 'px-3'
          }`}
          aria-label="Primary navigation"
        >
          {renderDesktopNav()}
        </nav>

        {/* Bottom Profile & System Status */}
        <div
          className={`border-t border-[var(--border-hairline)] ${
            sidebarCollapsed ? 'p-2.5 space-y-2' : 'p-3.5 space-y-3'
          }`}
        >
          {/* User Profile Card / Avatar */}
          {authUser ? (
            <div
              className="relative"
              onMouseEnter={() => setProfileTooltipOpen(true)}
              onMouseLeave={() => setProfileTooltipOpen(false)}
            >
              <div
                className={`flex items-center ${
                  sidebarCollapsed
                    ? 'justify-center py-1'
                    : 'gap-2.5 px-2.5 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/80'
                }`}
              >
                <div className="relative w-8 h-8 rounded-full gradient-strawberry-eggplant text-white font-display text-xs font-semibold flex items-center justify-center shrink-0">
                  {getInitials(authUser.name)}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--bg-surface-solid)] ${serviceDotClass}`}
                  />
                </div>

                <AnimatePresence initial={false}>
                  {!sidebarCollapsed && (
                    <motion.div
                      variants={NAV_LABEL_VARIANTS}
                      initial="hidden"
                      animate="visible"
                      exit="hidden"
                      className="min-w-0 flex-1"
                    >
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {authUser.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {authUser.email}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <AnimatePresence>
                {sidebarCollapsed && profileTooltipOpen && (
                  <motion.div
                    role="tooltip"
                    variants={TOOLTIP_VARIANTS}
                    initial="hidden"
                    animate="visible"
                    exit="hidden"
                    className="pointer-events-none absolute left-full top-1/2 -translate-y-1/2 ml-3 z-50 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border border-[var(--border-strong)] bg-[#142030] text-[#E9D8C8] dark:bg-[#1E3442] dark:text-[#FAF5EF] shadow-lg"
                  >
                    {authUser.name} · {serviceStatusLabel}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : null}

          {/* Consumer-friendly status (expanded) or compact dot */}
          {!sidebarCollapsed ? (
            <div className="px-2 py-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/70 flex items-center justify-center gap-2 text-xs">
              <span className={`w-2 h-2 rounded-full ${serviceDotClass}`} />
              <span className="font-medium text-[var(--text-primary)]">
                {serviceStatusLabel}
              </span>
            </div>
          ) : (
            <div
              className="flex justify-center py-1"
              title={serviceStatusLabel}
            >
              <span className={`w-2.5 h-2.5 rounded-full ${serviceDotClass}`} />
            </div>
          )}
        </div>
      </motion.aside>

      {/* Mobile Slide-In Drawer (< md) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <motion.div
              variants={MODAL_BACKDROP_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="fixed inset-0 bg-[#142030]/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              variants={DRAWER_VARIANTS}
              initial="hidden"
              animate="visible"
              exit="exit"
              drag="x"
              dragConstraints={{ left: -280, right: 0 }}
              dragElastic={0.08}
              onDragEnd={(_, info) => {
                if (info.offset.x < -70 || info.velocity.x < -300) {
                  setMobileMenuOpen(false);
                }
              }}
              className="relative z-10 w-72 max-w-[82vw] h-full flex flex-col bg-[var(--bg-surface-solid)] border-r border-[var(--border-hairline)] shadow-2xl"
            >
              <div className="h-16 px-5 flex items-center justify-between border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg gradient-strawberry-eggplant flex items-center justify-center text-white">
                    <Cpu className="w-4 h-4" />
                  </div>
                  <span className="font-display text-sm font-bold tracking-[0.18em]">
                    FRIDAY
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav
                className="flex-1 px-3 py-4 space-y-3 overflow-y-auto"
                aria-label="Mobile navigation"
              >
                {renderMobileNav()}
              </nav>
              <div className="p-4 border-t border-[var(--border-hairline)] text-xs space-y-2">
                {authUser && (
                  <div className="flex items-center gap-2.5 pb-2 border-b border-[var(--border-hairline)]">
                    <div className="w-7 h-7 rounded-full gradient-strawberry-eggplant text-white text-[11px] font-semibold flex items-center justify-center">
                      {getInitials(authUser.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {authUser.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {authUser.email}
                      </div>
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">System Status</span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <span className={`w-2 h-2 rounded-full ${serviceDotClass}`} />
                    {serviceStatusLabel}
                  </span>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 sticky top-0 z-20 px-4 sm:px-8 flex items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 -ml-2 rounded-lg text-[var(--text-secondary)] hover:bg-[#142030]/[0.06] dark:hover:bg-white/10 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[var(--text-muted)] whitespace-nowrap hidden sm:inline">
                FRIDAY
              </span>
              <span
                aria-hidden="true"
                className="text-[var(--text-muted)]/60 hidden sm:inline"
              >
                /
              </span>
              <h1 className="font-display font-semibold text-[var(--text-primary)] truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {authUser && (
              <MicrophoneStatus
                wakeWordEnabled={wakeWordEnabled}
                status={wakeWordStatus}
                errorDetail={wakeWordError}
                onToggleWakeWord={onToggleWakeWord}
              />
            )}

            {authUser ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#FF5C8D]/30 bg-[#FF5C8D]/10 text-[#732553] dark:text-[#FF5C8D]">
                  <User className="w-3.5 h-3.5" />
                  {authUser.name}
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)] text-[var(--text-primary)] hover:border-[#FF5C8D]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium gradient-strawberry-eggplant text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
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
