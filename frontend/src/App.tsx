/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/AppShell';
import { LoadingSkeleton } from './components/StateViews';
import { ToastContainer, type ToastItem } from './components/Toast';
import {
  isProtectedRoute,
  navPageToRoute,
  routeToNavPage,
  useRouter,
} from './hooks/useRouter';
import { CommandCenterPage } from './pages/CommandCenterPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { authApi } from './services/api/auth.api';
import { onUnauthorized } from './services/api/client';
import {
  loadAssistantSettings,
  saveAssistantSettings,
} from './services/settingsStorage';
import type {
  AssistantSettings,
  AuthUserProfile,
  BackendHealthStatus,
  NavPageId,
} from './types/friday';

const AppointmentsPage = lazy(() =>
  import('./pages/AppointmentsPage').then((m) => ({
    default: m.AppointmentsPage,
  })),
);
const ConversationHistoryPage = lazy(() =>
  import('./pages/ConversationHistoryPage').then((m) => ({
    default: m.ConversationHistoryPage,
  })),
);
const IntelligencePage = lazy(() =>
  import('./pages/IntelligencePage').then((m) => ({
    default: m.IntelligencePage,
  })),
);
const EvolutionLabPage = lazy(() =>
  import('./pages/EvolutionLabPage').then((m) => ({
    default: m.EvolutionLabPage,
  })),
);
const KnowledgeBasePage = lazy(() =>
  import('./pages/KnowledgeBasePage').then((m) => ({
    default: m.KnowledgeBasePage,
  })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

export default function App() {
  const { route, navigate } = useRouter();
  const [settings, setSettings] = useState<AssistantSettings>(() =>
    loadAssistantSettings(),
  );
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true,
  );
  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [health, setHealth] = useState<BackendHealthStatus | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback((type: ToastItem['type'], message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Protect /app/* routes and redirect authenticated users away from /login or /signup
  useEffect(() => {
    if (isProtectedRoute(route) && !authUser) {
      navigate('/login', true);
    } else if ((route === '/login' || route === '/signup') && authUser) {
      navigate('/app', true);
    }
  }, [route, authUser, navigate]);

  // Listen to OS color scheme changes for 'system' theme preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: 'dark' | 'light' = useMemo(() => {
    if (settings.theme === 'system') return systemDark ? 'dark' : 'light';
    return settings.theme;
  }, [settings.theme, systemDark]);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [resolvedTheme]);

  // Check backend health
  useEffect(() => {
    const controller = new AbortController();
    authApi
      .getHealth(controller.signal)
      .then((res) => {
        setHealth(res);
        setHealthError(false);
      })
      .catch(() => {
        setHealth(null);
        setHealthError(true);
      });
    return () => controller.abort();
  }, []);

  // Handle 401 unauthorized events globally
  useEffect(() => {
    return onUnauthorized(() => {
      setAuthUser(null);
      notify('error', 'Your session expired. Please sign in again.');
      navigate('/login', true);
    });
  }, [notify, navigate]);

  const handleUpdateSettings = useCallback(
    (partial: Partial<AssistantSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        saveAssistantSettings(next);
        return next;
      });

      if (authUser) {
        const payload: Parameters<typeof authApi.updatePreferences>[0] = {};
        if (partial.languagePreference) {
          payload.preferred_language = partial.languagePreference;
        }
        if (typeof partial.hinglishMode === 'boolean') {
          payload.hinglish_mode = partial.hinglishMode;
        }
        if (typeof partial.speakingRate === 'number') {
          payload.speaking_rate = partial.speakingRate;
        }
        if (typeof partial.bargeInEnabled === 'boolean') {
          payload.barge_in_enabled = partial.bargeInEnabled;
        }
        if (partial.theme === 'dark' || partial.theme === 'light') {
          payload.theme = partial.theme;
        }
        if (Object.keys(payload).length > 0) {
          authApi.updatePreferences(payload).catch(() => {});
        }
      }
    },
    [authUser],
  );

  const hydrateSettingsFromUser = (user: AuthUserProfile) => {
    const prefs = user.preferences || {};
    const nextPartial: Partial<AssistantSettings> = {};
    if (
      user.preferred_language === 'English' ||
      user.preferred_language === 'Hindi' ||
      user.preferred_language === 'Hinglish' ||
      user.preferred_language === 'Auto-Detect'
    ) {
      nextPartial.languagePreference = user.preferred_language;
    }
    if (typeof prefs.hinglish_mode === 'boolean') {
      nextPartial.hinglishMode = prefs.hinglish_mode;
    }
    if (typeof prefs.speaking_rate === 'number') {
      nextPartial.speakingRate = prefs.speaking_rate;
    }
    if (typeof prefs.barge_in_enabled === 'boolean') {
      nextPartial.bargeInEnabled = prefs.barge_in_enabled;
    }
    if (prefs.theme === 'dark' || prefs.theme === 'light') {
      nextPartial.theme = prefs.theme;
    }
    if (Object.keys(nextPartial).length > 0) {
      setSettings((prev) => {
        const next = { ...prev, ...nextPartial };
        saveAssistantSettings(next);
        return next;
      });
    }
  };

  const handleAuthenticated = (user: AuthUserProfile) => {
    setAuthUser(user);
    hydrateSettingsFromUser(user);
    notify('success', `Welcome back, ${user.name}.`);
  };

  const handleLogout = () => {
    authApi.logout();
    setAuthUser(null);
    notify('info', 'Signed out of FRIDAY.');
    navigate('/login');
  };

  const activePage: NavPageId = routeToNavPage(route);

  const toggleGlobalTheme = useCallback(() => {
    handleUpdateSettings({
      theme: resolvedTheme === 'dark' ? 'light' : 'dark',
    });
  }, [handleUpdateSettings, resolvedTheme]);

  return (
    <MotionConfig reducedMotion="user">
      {route === '/' && (
        <LandingPage
          isAuthenticated={Boolean(authUser)}
          resolvedTheme={resolvedTheme}
          onToggleTheme={toggleGlobalTheme}
          onNavigate={navigate}
        />
      )}

      {route === '/login' && (
        <LoginPage
          resolvedTheme={resolvedTheme}
          onToggleTheme={toggleGlobalTheme}
          onNavigate={navigate}
          onAuthenticated={handleAuthenticated}
        />
      )}

      {route === '/signup' && (
        <SignupPage
          resolvedTheme={resolvedTheme}
          onToggleTheme={toggleGlobalTheme}
          onNavigate={navigate}
          onAuthenticated={handleAuthenticated}
        />
      )}

      {isProtectedRoute(route) && authUser && (
        <AppShell
          activePage={activePage}
          onNavigate={(page) => navigate(navPageToRoute(page))}
          resolvedTheme={resolvedTheme}
          onToggleTheme={() =>
            handleUpdateSettings({
              theme: resolvedTheme === 'dark' ? 'light' : 'dark',
            })
          }
          health={health}
          healthError={healthError}
          authUser={authUser}
          onOpenAuth={() => navigate('/login')}
          onLogout={handleLogout}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              <Suspense fallback={<LoadingSkeleton rows={4} />}>
                {activePage === 'command' && (
                  <CommandCenterPage
                    settings={settings}
                    authUser={authUser}
                    health={health}
                    healthError={healthError}
                    onOpenAuth={() => navigate('/login')}
                    onNavigate={(page) => navigate(navPageToRoute(page))}
                    onNotify={notify}
                  />
                )}
                {activePage === 'appointments' && (
                  <AppointmentsPage
                    authUser={authUser}
                    onOpenAuth={() => navigate('/login')}
                    onNotify={notify}
                  />
                )}
                {activePage === 'history' && (
                  <ConversationHistoryPage
                    authUser={authUser}
                    onOpenAuth={() => navigate('/login')}
                    onNavigate={(page) => navigate(navPageToRoute(page))}
                    onNotify={notify}
                  />
                )}
                {activePage === 'intelligence' && (
                  <IntelligencePage
                    authUser={authUser}
                    resolvedTheme={resolvedTheme}
                    onOpenAuth={() => navigate('/login')}
                  />
                )}
                {activePage === 'evolution' && (
                  <EvolutionLabPage
                    authUser={authUser}
                    onOpenAuth={() => navigate('/login')}
                    onNotify={notify}
                  />
                )}
                {activePage === 'knowledge' && (
                  <KnowledgeBasePage
                    authUser={authUser}
                    onOpenAuth={() => navigate('/login')}
                    onNotify={notify}
                  />
                )}
                {activePage === 'settings' && (
                  <SettingsPage
                    settings={settings}
                    onUpdateSettings={handleUpdateSettings}
                    authUser={authUser}
                    onOpenAuth={() => navigate('/login')}
                    onLogout={handleLogout}
                    onNotify={notify}
                  />
                )}
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </AppShell>
      )}

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </MotionConfig>
  );
}
