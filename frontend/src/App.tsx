/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/AppShell';
import { PAGE_TRANSITION_VARIANTS } from './components/motion/dashboardVariants';
import { FirstTimeWelcome } from './components/onboarding/FirstTimeWelcome';
import { ParticleTransition } from './components/particles/ParticleTransition';
import { LoadingSkeleton } from './components/StateViews';
import { ToastContainer, type ToastItem } from './components/Toast';
import {
  isProtectedRoute,
  navPageToRoute,
  routeToNavPage,
  useRouter,
} from './hooks/useRouter';
import { useWakeWord } from './hooks/useWakeWord';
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
  const [showSignInInit, setShowSignInInit] = useState(false);
  const [isSpeakingTts, setIsSpeakingTts] = useState(false);
  const [isManualMicActive, setIsManualMicActive] = useState(false);
  const [wakeTrigger, setWakeTrigger] = useState<{
    id: number;
    inlineCommand?: string;
  } | null>(null);
  const [health, setHealth] = useState<BackendHealthStatus | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [themeTransition, setThemeTransition] = useState<{
    id: number;
    origin: { x: number; y: number } | null;
    targetTheme: 'dark' | 'light';
  }>({ id: 0, origin: null, targetTheme: 'dark' });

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
        if (typeof partial.speechOutputEnabled === 'boolean') {
          payload.speech_output_enabled = partial.speechOutputEnabled;
        }
        if (typeof partial.browserVoiceUri === 'string') {
          payload.browser_voice_uri = partial.browserVoiceUri;
        }
        if (typeof partial.wakeWordEnabled === 'boolean') {
          payload.wake_word_enabled = partial.wakeWordEnabled;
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
    if (typeof prefs.speech_output_enabled === 'boolean') {
      nextPartial.speechOutputEnabled = prefs.speech_output_enabled;
    }
    if (typeof prefs.browser_voice_uri === 'string') {
      nextPartial.browserVoiceUri = prefs.browser_voice_uri;
    }
    if (typeof prefs.wake_word_enabled === 'boolean') {
      nextPartial.wakeWordEnabled = prefs.wake_word_enabled;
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
    if (user.has_completed_welcome_sequence !== false) {
      setShowSignInInit(true);
    }
    notify('success', `Welcome back, ${user.name}.`);
  };

  const handleLogout = () => {
    authApi.logout();
    setAuthUser(null);
    setShowSignInInit(false);
    notify('info', 'Signed out of FRIDAY.');
    navigate('/login');
  };

  const activePage: NavPageId = routeToNavPage(route);
  const isAdmin = authUser?.role === 'admin';

  const handleWakeDetected = useCallback(
    (inlineCommand?: string) => {
      if (activePage !== 'command' && activePage !== 'chat') {
        navigate('/app');
      }
      setWakeTrigger((prev) => ({
        id: (prev?.id ?? 0) + 1,
        inlineCommand,
      }));
    },
    [activePage, navigate],
  );

  const wakeWord = useWakeWord({
    enabled: Boolean(
      settings.wakeWordEnabled &&
        authUser &&
        authUser.has_completed_welcome_sequence !== false &&
        !showSignInInit,
    ),
    isAuthenticated: Boolean(authUser),
    isSpeaking: isSpeakingTts,
    isManualMicActive,
    lang: settings.languagePreference === 'Hindi' ? 'hi-IN' : 'en-IN',
    onWakeDetected: handleWakeDetected,
  });

  const toggleGlobalTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const nextTheme: 'dark' | 'light' =
        resolvedTheme === 'dark' ? 'light' : 'dark';
      setThemeTransition((prev) => ({
        id: prev.id + 1,
        origin: origin ?? null,
        targetTheme: nextTheme,
      }));
      handleUpdateSettings({ theme: nextTheme });
    },
    [handleUpdateSettings, resolvedTheme],
  );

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

      {isProtectedRoute(route) &&
        authUser &&
        (authUser.has_completed_welcome_sequence === false ||
          showSignInInit) && (
          <FirstTimeWelcome
            mode={
              authUser.has_completed_welcome_sequence === false
                ? 'first-time'
                : 'signin'
            }
            user={authUser}
            resolvedTheme={resolvedTheme}
            onComplete={(updatedUser) => {
              setAuthUser(updatedUser);
              setShowSignInInit(false);
            }}
          />
        )}

      {isProtectedRoute(route) &&
        authUser &&
        authUser.has_completed_welcome_sequence !== false &&
        !showSignInInit && (
          <AppShell
          activePage={activePage}
          onNavigate={(page) => navigate(navPageToRoute(page))}
          resolvedTheme={resolvedTheme}
          onToggleTheme={toggleGlobalTheme}
          health={health}
          healthError={healthError}
          authUser={authUser}
          wakeWordEnabled={settings.wakeWordEnabled}
          wakeWordStatus={wakeWord.status}
          wakeWordError={wakeWord.errorDetail}
          onToggleWakeWord={() =>
            handleUpdateSettings({ wakeWordEnabled: !settings.wakeWordEnabled })
          }
          onOpenAuth={() => navigate('/login')}
          onLogout={handleLogout}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              variants={PAGE_TRANSITION_VARIANTS}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              <Suspense fallback={<LoadingSkeleton rows={4} />}>
                {(activePage === 'command' || activePage === 'chat') && (
                  <CommandCenterPage
                    mode={activePage === 'chat' ? 'chat' : 'dashboard'}
                    settings={settings}
                    resolvedTheme={resolvedTheme}
                    authUser={authUser}
                    health={health}
                    healthError={healthError}
                    wakeTrigger={wakeTrigger}
                    onSpeakingChange={setIsSpeakingTts}
                    onManualMicChange={setIsManualMicActive}
                    onUpdateSettings={handleUpdateSettings}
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
                {(activePage === 'intelligence' || activePage === 'evolution') &&
                  !isAdmin && (
                    <div className="liquid-glass rounded-2xl p-8 max-w-lg mx-auto my-8 text-center space-y-3">
                      <h2 className="font-display text-lg font-semibold">
                        Administrator Access Required
                      </h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        This section is restricted to FRIDAY administrators.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate('/app')}
                        className="px-4 py-2 rounded-xl text-xs font-semibold gradient-strawberry-eggplant text-white cursor-pointer"
                      >
                        Return to Dashboard
                      </button>
                    </div>
                  )}
                {activePage === 'intelligence' && isAdmin && (
                  <IntelligencePage
                    authUser={authUser}
                    resolvedTheme={resolvedTheme}
                    onOpenAuth={() => navigate('/login')}
                  />
                )}
                {activePage === 'evolution' && isAdmin && (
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
                    wakeWordStatus={wakeWord.status}
                    wakeWordError={wakeWord.errorDetail}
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

      <ParticleTransition
        transitionId={themeTransition.id}
        origin={themeTransition.origin}
        targetTheme={themeTransition.targetTheme}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </MotionConfig>
  );
}
