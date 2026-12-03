import {
  Bell,
  Languages,
  LogOut,
  Mic,
  Monitor,
  Moon,
  Shield,
  Sun,
  User,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { WakeWordStatus } from '../hooks/useWakeWord';
import {
  FRIDAY_VOICE_DEFAULTS,
  selectFridayFemaleVoice,
  sortVoicesForPicker,
} from '../utils/voiceConfiguration';
import type {
  AssistantSettings,
  AuthUserProfile,
  LanguagePreference,
  ThemePreference,
} from '../types/friday';

interface SettingsPageProps {
  settings: AssistantSettings;
  onUpdateSettings: (partial: Partial<AssistantSettings>) => void;
  authUser: AuthUserProfile | null;
  wakeWordStatus: WakeWordStatus;
  wakeWordError?: string | null;
  onOpenAuth: () => void;
  onLogout: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function SettingsPage({
  settings,
  onUpdateSettings,
  authUser,
  wakeWordStatus,
  wakeWordError,
  onOpenAuth,
  onLogout,
  onNotify,
}: SettingsPageProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [micTesting, setMicTesting] = useState(false);
  const [micTestLevel, setMicTestLevel] = useState(0);
  const [micTestNote, setMicTestNote] = useState<string | null>(null);
  const micTestCleanupRef = useRef<(() => void) | null>(null);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );

  const sortedVoices = useMemo(() => sortVoicesForPicker(voices), [voices]);

  useEffect(() => {
    return () => {
      micTestCleanupRef.current?.();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const handleTestVoice = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onNotify('error', 'Browser speech synthesis is unavailable.');
      return;
    }
    window.speechSynthesis.cancel();
    const text = settings.hinglishMode
      ? 'Namaste! Main FRIDAY hoon. Aapki Indian English voice ready hai.'
      : 'Hello! I am FRIDAY. Your Indian English voice is active and ready.';
    const utterance = new SpeechSynthesisUtterance(text);
    const chosen = selectFridayFemaleVoice(
      voices,
      settings.browserVoiceUri || undefined,
      FRIDAY_VOICE_DEFAULTS.lang,
    );
    if (chosen) utterance.voice = chosen;
    utterance.lang = chosen?.lang || FRIDAY_VOICE_DEFAULTS.lang;
    utterance.rate = settings.speakingRate;
    utterance.pitch = FRIDAY_VOICE_DEFAULTS.pitch;
    window.speechSynthesis.speak(utterance);
    onNotify(
      'info',
      chosen
        ? `Playing voice preview (${chosen.name} · ${chosen.lang}).`
        : 'Playing voice preview.',
    );
  };

  const handleTestMicrophone = async () => {
    if (micTesting) {
      micTestCleanupRef.current?.();
      return;
    }
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setMicTestNote('Microphone capture is not supported in this browser.');
      onNotify('error', 'Microphone capture is not supported in this browser.');
      return;
    }

    setMicTesting(true);
    setMicTestNote('Listening locally for 4 seconds... Speak normally.');
    setMicTestLevel(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      const ctx = AudioCtx ? new AudioCtx() : null;
      const analyser = ctx ? ctx.createAnalyser() : null;
      let raf = 0;

      if (ctx && analyser) {
        analyser.fftSize = 128;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) sum += data[i];
          const avg = sum / Math.max(1, data.length) / 255;
          setMicTestLevel(Math.min(1, avg * 2.4));
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }

      const cleanup = () => {
        if (raf) cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        if (ctx) ctx.close().catch(() => {});
        setMicTesting(false);
        setMicTestLevel(0);
        micTestCleanupRef.current = null;
      };

      micTestCleanupRef.current = cleanup;
      window.setTimeout(() => {
        cleanup();
        setMicTestNote('Microphone verified locally. No audio was stored or sent.');
      }, 4000);
    } catch (err) {
      setMicTesting(false);
      const msg =
        err instanceof Error && err.message.toLowerCase().includes('denied')
          ? 'Microphone permission denied. Allow mic access in your browser site settings.'
          : 'Could not access microphone. Check your device connection.';
      setMicTestNote(msg);
      onNotify('error', msg);
    }
  };

  const handleToggleNotifications = async (enabled: boolean) => {
    if (!enabled) {
      onUpdateSettings({ notificationsEnabled: false });
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      onNotify('error', 'Browser notifications are not supported here.');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      onNotify('success', 'Notifications enabled.');
    } else {
      onUpdateSettings({ notificationsEnabled: false });
      onNotify('error', 'Notification permission was denied.');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          Preferences & Account
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Personalize your appearance, voice output, language, and account
          settings.
        </p>
      </div>

      {/* Section 1: Appearance */}
      <section className="liquid-glass rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
          <Sun className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Appearance
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'dark',
                label: 'Graphite Dark',
                desc: 'Low-glare dark surfaces',
                icon: Moon,
              },
              {
                id: 'light',
                label: 'Alabaster Light',
                desc: 'Warm off-white surfaces',
                icon: Sun,
              },
              {
                id: 'system',
                label: 'System Default',
                desc: 'Match OS appearance',
                icon: Monitor,
              },
            ] as Array<{
              id: ThemePreference;
              label: string;
              desc: string;
              icon: typeof Sun;
            }>
          ).map((opt) => {
            const Icon = opt.icon;
            const active = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ theme: opt.id })}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-cyan-500 bg-cyan-500/10'
                    : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                  <Icon className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                  <span>{opt.label}</span>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: Voice Preferences */}
      <section className="liquid-glass rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Voice Preferences
            </h3>
          </div>
          <button
            type="button"
            onClick={handleTestVoice}
            disabled={!settings.speechOutputEnabled}
            className="px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer disabled:opacity-45"
          >
            Test Voice
          </button>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              Speech Output
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Speak FRIDAY responses aloud using your device voice engine.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.speechOutputEnabled}
            onChange={(e) =>
              onUpdateSettings({ speechOutputEnabled: e.target.checked })
            }
            className="w-4 h-4 accent-cyan-500 cursor-pointer"
          />
        </label>

        {voices.length > 0 && (
          <div>
            <label
              htmlFor="browser-voice-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Detected System Voice
            </label>
            <select
              id="browser-voice-select"
              value={settings.browserVoiceUri}
              onChange={(e) =>
                onUpdateSettings({ browserVoiceUri: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
            >
              <option value="">
                Auto (Indian English Female · en-IN)
              </option>
              {sortedVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-300 font-medium">
              Speaking Rate
            </span>
            <span className="font-mono-tabular text-slate-900 dark:text-white">
              {settings.speakingRate.toFixed(2)}x
            </span>
          </div>
          <input
            type="range"
            min="0.75"
            max="1.4"
            step="0.05"
            value={settings.speakingRate}
            onChange={(e) =>
              onUpdateSettings({ speakingRate: parseFloat(e.target.value) })
            }
            aria-label="Speaking rate"
            className="w-full accent-cyan-500 cursor-pointer"
          />
        </div>

        <label className="flex items-center justify-between gap-4 pt-3 border-t border-slate-200/80 dark:border-white/[0.08] cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              Allow Voice Barge-In
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Tap the microphone while FRIDAY is speaking to interrupt and
              listen immediately.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.bargeInEnabled}
            onChange={(e) =>
              onUpdateSettings({ bargeInEnabled: e.target.checked })
            }
            className="w-4 h-4 accent-cyan-500 cursor-pointer"
          />
        </label>
      </section>

      {/* Section 2B: Wake-Word Activation ("Hey FRIDAY") */}
      <section className="liquid-glass rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-[#732553] dark:text-[#FF5C8D]" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Hands-Free Wake Word (&ldquo;Hey FRIDAY&rdquo;)
            </h3>
          </div>
          <button
            type="button"
            onClick={handleTestMicrophone}
            className="px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--border-strong)] hover:border-[#FF5C8D] transition-colors cursor-pointer"
          >
            {micTesting ? 'Stop Mic Test' : 'Test Microphone'}
          </button>
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              Enable Foreground &ldquo;Hey FRIDAY&rdquo; Listening
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Opt-in. Requests microphone permission and listens only while
              FRIDAY is open and visible in your active browser tab.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.wakeWordEnabled}
            onChange={(e) =>
              onUpdateSettings({ wakeWordEnabled: e.target.checked })
            }
            className="w-4 h-4 accent-[#FF5C8D] cursor-pointer"
          />
        </label>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/70 p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Wake Phrase</span>
            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
              &ldquo;Hey FRIDAY&rdquo;
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Microphone Status</span>
            <span className="font-medium text-[var(--text-primary)]">
              {wakeWordStatus.replace(/_/g, ' ')}
            </span>
          </div>
          {wakeWordError && (
            <p className="text-rose-600 dark:text-rose-400 pt-1">
              {wakeWordError}
            </p>
          )}
        </div>

        {micTesting && (
          <div className="space-y-1.5">
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full gradient-strawberry-eggplant transition-all duration-75"
                style={{ width: `${Math.round(micTestLevel * 100)}%` }}
              />
            </div>
          </div>
        )}
        {micTestNote && (
          <p className="text-xs text-[var(--text-secondary)]">{micTestNote}</p>
        )}

        <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
          Privacy: FRIDAY never records or stores ambient audio and never sends
          commands to the AI assistant until &ldquo;Hey FRIDAY&rdquo; is
          detected. Listening automatically pauses when you switch tabs or
          while FRIDAY is speaking, and stops when you sign out.
        </p>
      </section>

      {/* Section 3: Language */}
      <section className="liquid-glass rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
          <Languages className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Language
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {(
            ['English', 'Hindi', 'Hinglish', 'Auto-Detect'] as LanguagePreference[]
          ).map((lang) => {
            const active = settings.languagePreference === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    languagePreference: lang,
                    hinglishMode: lang === 'Hinglish',
                  })
                }
                className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                    : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                {lang}
              </button>
            );
          })}
        </div>

        <label className="flex items-center justify-between gap-4 pt-3 border-t border-slate-200/80 dark:border-white/[0.08] cursor-pointer">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              Conversational Hinglish Replies
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Instructs FRIDAY to respond in natural Hindi + English phrasing.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.hinglishMode}
            onChange={(e) =>
              onUpdateSettings({ hinglishMode: e.target.checked })
            }
            className="w-4 h-4 accent-cyan-500 cursor-pointer"
          />
        </label>
      </section>

      {/* Section 4: Notifications */}
      {notifPermission !== 'unsupported' && (
        <section className="liquid-glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
            <Bell className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Notifications
            </h3>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Browser Reminders & Escalation Alerts
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Permission status: <span className="capitalize">{notifPermission}</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={
                settings.notificationsEnabled && notifPermission === 'granted'
              }
              onChange={(e) => handleToggleNotifications(e.target.checked)}
              className="w-4 h-4 accent-cyan-500 cursor-pointer"
            />
          </label>
        </section>
      )}

      {/* Section 5: Account & Privacy */}
      <section className="liquid-glass rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
          <Shield className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Account & Privacy
          </h3>
        </div>

        {authUser ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Name</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  {authUser.name}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Email</div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                  {authUser.email}
                </div>
              </div>
              {authUser.phone && (
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Phone</div>
                  <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                    {authUser.phone}
                  </div>
                </div>
              )}
              <div>
                <div className="text-slate-500 dark:text-slate-400">
                  Session Storage
                </div>
                <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                  In-memory token (cleared on tab close)
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in to sync your preferences across sessions.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
