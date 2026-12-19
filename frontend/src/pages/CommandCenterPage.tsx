import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Clock,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DailyBriefing,
  buildGroundedDailySummary,
} from '../components/dashboard/DailyBriefing';
import {
  ParticleWave,
  type ParticleWaveMode,
} from '../components/particles/ParticleWave';
import { appointmentsApi } from '../services/api/appointments.api';
import { chatApi } from '../services/api/chat.api';
import { ApiClientError } from '../services/api/client';
import {
  FRIDAY_VOICE_DEFAULTS,
  loadAvailableVoices,
  selectFridayFemaleVoice,
} from '../utils/voiceConfiguration';
import type {
  Appointment,
  AssistantSettings,
  AuthUserProfile,
  BackendHealthStatus,
  ConversationSession,
  NavPageId,
  OrbState,
  TranscriptMessage,
} from '../types/friday';

interface CommandCenterPageProps {
  mode?: 'dashboard' | 'chat';
  settings: AssistantSettings;
  resolvedTheme: 'dark' | 'light';
  authUser: AuthUserProfile | null;
  health: BackendHealthStatus | null;
  healthError: boolean;
  wakeTrigger?: { id: number; inlineCommand?: string } | null;
  onSpeakingChange?: (speaking: boolean) => void;
  onManualMicChange?: (active: boolean) => void;
  onUpdateSettings?: (partial: Partial<AssistantSettings>) => void;
  onOpenAuth: () => void;
  onNavigate: (page: NavPageId) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<
    ArrayLike<{ transcript: string; confidence: number }> & {
      isFinal?: boolean;
    }
  >;
}

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function resolveSpeechLang(settings: AssistantSettings): string {
  if (settings.languagePreference === 'Hindi') return 'hi-IN';
  return 'en-IN';
}

function toConsumerFriendlyError(err: unknown): string {
  if (err instanceof ApiClientError) {
    const status = err.status ?? 0;
    if (status === 401) {
      return 'Your session has expired. Please sign in again.';
    }
    if (status === 403) {
      return 'You do not have permission to perform this action.';
    }
    if (status >= 500 || /gemini|api|404|503|timeout/i.test(err.message)) {
      return 'FRIDAY is temporarily unable to respond. Please try again.';
    }
    return err.message;
  }
  return 'FRIDAY is temporarily unable to respond. Please try again.';
}

export function CommandCenterPage({
  mode = 'dashboard',
  settings,
  resolvedTheme,
  authUser,
  health,
  healthError,
  wakeTrigger,
  onSpeakingChange,
  onManualMicChange,
  onUpdateSettings,
  onOpenAuth,
  onNavigate,
  onNotify,
}: CommandCenterPageProps) {
  const [now, setNow] = useState(() => new Date());
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [frequencyData, setFrequencyData] = useState<Uint8Array | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [isSpeakingTts, setIsSpeakingTts] = useState(false);
  const [liveInterim, setLiveInterim] = useState('');
  const [micError, setMicError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [pendingConfirmation, setPendingConfirmation] = useState(false);
  const [inlinePin, setInlinePin] = useState('');

  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [pendingAppointments, setPendingAppointments] = useState<Appointment[]>(
    [],
  );
  const [recentConversations, setRecentConversations] = useState<
    ConversationSession[]
  >([]);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [summaryTriggerId, setSummaryTriggerId] = useState(0);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const rafRef = useRef<number>(0);
  const ttsEnvelopeTimerRef = useRef<number | null>(null);
  const lastWakeIdRef = useRef<number>(0);

  // Notify parent wake-word controller about speaking & manual mic state
  useEffect(() => {
    onSpeakingChange?.(isSpeakingTts);
  }, [isSpeakingTts, onSpeakingChange]);

  useEffect(() => {
    onManualMicChange?.(micActive);
  }, [micActive, onManualMicChange]);

  // Reset conversation when switching into New Chat mode
  useEffect(() => {
    if (mode === 'chat') {
      setSessionId(undefined);
      setTranscript([]);
      setPendingConfirmation(false);
      setInlinePin('');
    }
  }, [mode]);

  // Live clock
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Load real consumer schedule & conversations when authenticated
  const loadDashboardData = useCallback(async () => {
    if (!authUser) {
      setPendingAppointments([]);
      setRecentConversations([]);
      return;
    }
    setMetricsLoading(true);
    try {
      const [appts, convs] = await Promise.all([
        appointmentsApi.list(),
        chatApi.listHistory(),
      ]);
      setPendingAppointments(
        appts.filter((a) => a.status !== 'cancelled'),
      );
      setRecentConversations(convs.slice(0, 4));
    } catch {
      // Keep empty if unavailable
    } finally {
      setMetricsLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    if (settings.transcriptAutoScroll) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcript, liveInterim, settings.transcriptAutoScroll]);

  const stopSpeaking = useCallback(() => {
    if (ttsEnvelopeTimerRef.current) {
      window.clearInterval(ttsEnvelopeTimerRef.current);
      ttsEnvelopeTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeakingTts(false);
    setOrbState((prev) => (prev === 'speaking' ? 'idle' : prev));
    setAudioLevel(0);
  }, []);

  const stopMicrophoneCapture = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicActive(false);
    setLiveInterim('');
    setFrequencyData(null);
    setAudioLevel(0);
    setOrbState((prev) => (prev === 'listening' ? 'idle' : prev));
  }, []);

  useEffect(() => {
    return () => {
      stopMicrophoneCapture();
      stopSpeaking();
    };
  }, [stopMicrophoneCapture, stopSpeaking]);

  const speakResponse = useCallback(
    async (text: string, requiresConfirmation: boolean) => {
      if (!settings.speechOutputEnabled) return;
      if (authUser) {
        chatApi
          .speakVoice({
            text,
            speaking_rate: settings.speakingRate,
            language: settings.languagePreference,
          })
          .catch(() => {});
      }
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      const voices = await loadAvailableVoices(400);
      const speechLang = resolveSpeechLang(settings);
      const selectedVoice = selectFridayFemaleVoice(
        voices,
        settings.browserVoiceUri || undefined,
        speechLang.split('-')[0],
      );

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      if (selectedVoice) utterance.voice = selectedVoice;
      utterance.rate = settings.speakingRate;
      utterance.pitch = FRIDAY_VOICE_DEFAULTS.pitch;
      utterance.lang = speechLang;
      utterance.onstart = () => {
        setIsSpeakingTts(true);
        setOrbState('speaking');
        setAudioLevel(0.55);
        let tick = 0;
        if (ttsEnvelopeTimerRef.current) {
          window.clearInterval(ttsEnvelopeTimerRef.current);
        }
        ttsEnvelopeTimerRef.current = window.setInterval(() => {
          tick += 1;
          setAudioLevel(0.42 + 0.36 * Math.abs(Math.sin(tick * 0.65)));
        }, 75);
      };
      utterance.onboundary = () => {
        setAudioLevel(0.84);
      };
      utterance.onend = () => {
        if (ttsEnvelopeTimerRef.current) {
          window.clearInterval(ttsEnvelopeTimerRef.current);
          ttsEnvelopeTimerRef.current = null;
        }
        setIsSpeakingTts(false);
        setOrbState(requiresConfirmation ? 'action_required' : 'idle');
        setAudioLevel(0);
      };
      utterance.onerror = () => {
        if (ttsEnvelopeTimerRef.current) {
          window.clearInterval(ttsEnvelopeTimerRef.current);
          ttsEnvelopeTimerRef.current = null;
        }
        setIsSpeakingTts(false);
        setOrbState(requiresConfirmation ? 'action_required' : 'idle');
        setAudioLevel(0);
      };
      window.speechSynthesis.speak(utterance);
    },
    [authUser, settings],
  );

  const sendCommand = useCallback(
    async (rawText: string, confirmAction?: boolean) => {
      const prompt = rawText.trim();
      if (!prompt || isSending) return;

      if (!authUser) {
        setMicError('Sign in to send commands to FRIDAY.');
        onOpenAuth();
        return;
      }

      stopSpeaking();
      setMicError(null);
      setIsSending(true);
      setOrbState('processing');

      const userMsg: TranscriptMessage = {
        id: `usr-${Date.now()}`,
        role: 'user',
        content: prompt,
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      setTranscript((prev) => [...prev, userMsg]);
      setInputValue('');

      // Handle daily summary requests directly from real user data
      if (
        !confirmAction &&
        /\b(daily\s+summary|summarize\s+my\s+day|brief\s+me\s+on\s+my\s+day|my\s+day\s+summary)\b/i.test(
          prompt,
        )
      ) {
        const firstName = authUser.name.trim().split(/\s+/)[0] || 'there';
        const summary = buildGroundedDailySummary(
          firstName,
          pendingAppointments,
          recentConversations,
        );
        const assistantMsg: TranscriptMessage = {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          content: summary.text,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };
        setTranscript((prev) => [...prev, assistantMsg]);
        setSummaryTriggerId((n) => n + 1);
        setOrbState('idle');
        setIsSending(false);
        return;
      }

      const startTime = performance.now();
      try {
        const res = await chatApi.sendMessage({
          message: prompt,
          session_id: sessionId,
          language: settings.languagePreference,
          hinglish_mode: settings.hinglishMode,
          pin: inlinePin.trim() || undefined,
          confirm_action: confirmAction,
        });

        const latencyMs = Math.round(performance.now() - startTime);
        if (res.session_id) setSessionId(res.session_id);
        setPendingConfirmation(Boolean(res.confirmation_required));
        if (!res.confirmation_required) setInlinePin('');

        const assistantMsg: TranscriptMessage = {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          content: res.response,
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          intent: res.intent,
          actionStatus: res.action_status,
          latencyMs,
        };
        setTranscript((prev) => [...prev, assistantMsg]);
        setOrbState(res.confirmation_required ? 'action_required' : 'idle');
        speakResponse(res.response, Boolean(res.confirmation_required));
        loadDashboardData();
      } catch (err) {
        setOrbState('error');
        const msg = toConsumerFriendlyError(err);
        setTranscript((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            role: 'system',
            content: msg,
            timestamp: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        ]);
        onNotify('error', msg);
      } finally {
        setIsSending(false);
      }
    },
    [
      authUser,
      inlinePin,
      isSending,
      loadDashboardData,
      onNotify,
      onOpenAuth,
      pendingAppointments,
      recentConversations,
      sessionId,
      settings.hinglishMode,
      settings.languagePreference,
      speakResponse,
      stopSpeaking,
    ],
  );

  const startMicrophoneCapture = async () => {
    setMicError(null);
    if (isSpeakingTts) {
      if (settings.bargeInEnabled) {
        stopSpeaking();
      } else {
        return;
      }
    }

    const SpeechCtor =
      typeof window !== 'undefined'
        ? (
            window as unknown as {
              SpeechRecognition?: new () => BrowserSpeechRecognition;
              webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
            }
          ).SpeechRecognition ||
          (
            window as unknown as {
              webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
            }
          ).webkitSpeechRecognition
        : undefined;

    const isMobileDevice =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    if (!SpeechCtor && (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia)) {
      setOrbState('error');
      setMicError('Voice input is not supported in this browser. Open in Chrome or Safari, or type below.');
      return;
    }

    const attachRecognition = (skipStream: boolean) => {
      if (!SpeechCtor) {
        setMicError(
          'Live speech-to-text is unavailable in this browser. Open in Chrome or Safari, or type your command below.',
        );
        return;
      }

      let latestInterim = '';
      let submitted = false;
      const recognition = new SpeechCtor();
      recognition.lang = resolveSpeechLang(settings);
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      if (skipStream) {
        setMicActive(true);
        setOrbState('listening');
        let pulseTick = 0;
        const pulse = () => {
          pulseTick += 1;
          setAudioLevel(0.28 + 0.22 * Math.abs(Math.sin(pulseTick * 0.14)));
          rafRef.current = requestAnimationFrame(pulse);
        };
        rafRef.current = requestAnimationFrame(pulse);
      }

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const txt = res[0]?.transcript || '';
          if (res.isFinal) {
            finalText += txt;
          } else {
            interim += txt;
          }
        }
        latestInterim = interim;
        setLiveInterim(interim);
        if (interim.trim()) {
          setAudioLevel(0.72);
        }
        if (finalText.trim() && !submitted) {
          submitted = true;
          latestInterim = '';
          setLiveInterim('');
          stopMicrophoneCapture();
          if (authUser) {
            chatApi
              .transcribeVoice({
                transcript: finalText.trim(),
                language: settings.languagePreference,
                session_id: sessionId,
              })
              .catch(() => {});
          }
          sendCommand(finalText.trim());
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setMicError('Microphone permission was denied. Enable mic access in your phone browser settings.');
          setOrbState('error');
        } else if (event.error === 'audio-capture' && !skipStream) {
          // Some devices forbid holding getUserMedia + SpeechRecognition simultaneously; retry with SpeechRecognition alone
          stopMicrophoneCapture();
          attachRecognition(true);
          return;
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setMicError(`Voice recognition error: ${event.error}`);
          setOrbState('error');
        }
        stopMicrophoneCapture();
      };

      recognition.onend = () => {
        const pending = latestInterim.trim();
        stopMicrophoneCapture();
        // Mobile browsers sometimes fire onend right after speech without emitting isFinal
        if (pending && !submitted) {
          submitted = true;
          setLiveInterim('');
          if (authUser) {
            chatApi
              .transcribeVoice({
                transcript: pending,
                language: settings.languagePreference,
                session_id: sessionId,
              })
              .catch(() => {});
          }
          sendCommand(pending);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        stopMicrophoneCapture();
        setOrbState('error');
        setMicError('Could not start voice recognition. Tap to try again.');
      }
    };

    // On mobile (Android/iOS), OS audio drivers grant exclusive mic access to SpeechRecognition,
    // so holding an open getUserMedia stream blocks SpeechRecognition from capturing audio.
    if (isMobileDevice && SpeechCtor) {
      attachRecognition(true);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      if (SpeechCtor) {
        attachRecognition(true);
      } else {
        setOrbState('error');
        setMicError('Microphone capture is not supported in this browser.');
      }
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      const audioCtx = AudioCtx ? new AudioCtx() : null;
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      if (audioCtx) {
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        setMicActive(true);
        setOrbState('listening');

        const tick = () => {
          analyser.getByteFrequencyData(dataArray);
          const avg =
            dataArray.reduce((acc, v) => acc + v, 0) / dataArray.length / 255;
          setAudioLevel(Math.min(1, avg * 2.1));
          setFrequencyData(new Uint8Array(dataArray));
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setMicActive(true);
        setOrbState('listening');
      }

      attachRecognition(false);
    } catch (err) {
      setOrbState('error');
      setMicError(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Enable mic access in browser settings.'
          : 'Unable to access microphone.',
      );
    }
  };

  const handleToggleMic = () => {
    if (micActive) {
      stopMicrophoneCapture();
    } else {
      startMicrophoneCapture();
    }
  };

  // Handle "Hey FRIDAY" wake-word triggers
  useEffect(() => {
    if (!wakeTrigger || wakeTrigger.id === lastWakeIdRef.current) return;
    lastWakeIdRef.current = wakeTrigger.id;
    if (wakeTrigger.inlineCommand) {
      sendCommand(wakeTrigger.inlineCommand);
    } else if (!micActive) {
      startMicrophoneCapture();
    }
  });

  const formattedDate = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const backendStatusText = healthError
    ? 'Backend Offline'
    : !health
      ? 'Checking Service...'
      : health.status === 'healthy'
        ? 'All Systems Ready'
        : 'Service Degraded';

  return (
    <div className="space-y-6">
      {/* Contextual Greeting & Status Header */}
      <section className="liquid-glass rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
            {getGreeting(now.getHours())}
            {authUser ? `, ${authUser.name.split(' ')[0]}.` : '.'}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            {mode === 'chat'
              ? 'Start a fresh conversation — type or tap the mic to ask FRIDAY.'
              : 'What would you like to get done today?'}{' '}
            <span className="text-[var(--text-muted)]">
              · {formattedDate} · {formattedTime}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/80 text-xs font-medium">
            <span
              className={`w-2 h-2 rounded-full ${
                healthError
                  ? 'bg-rose-500'
                  : !health
                    ? 'bg-[#85A3B2] animate-pulse'
                    : health.status === 'healthy'
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
              }`}
            />
            <span>{backendStatusText}</span>
          </div>

          {!authUser && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium gradient-strawberry-eggplant text-white hover:opacity-95 transition-opacity cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Sign In
            </button>
          )}
        </div>
      </section>

      {/* Daily Briefing ("Your Day with FRIDAY") on Dashboard */}
      {mode === 'dashboard' && authUser && (
        <DailyBriefing
          userName={authUser.name}
          appointments={pendingAppointments}
          conversations={recentConversations}
          loading={metricsLoading}
          isSpeaking={isSpeakingTts}
          speechEnabled={settings.speechOutputEnabled}
          externalTriggerId={summaryTriggerId}
          onSpeakText={(text) => speakResponse(text, false)}
          onStopSpeaking={stopSpeaking}
          onQuickPrompt={(prompt) => sendCommand(prompt)}
        />
      )}

      {/* Main Voice Orb + Transcript Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Central Particle Voice Interface */}
        <section className="lg:col-span-5 liquid-glass rounded-2xl p-6 flex flex-col items-center text-center space-y-5">
          <div className="w-full h-56 sm:h-64 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 overflow-hidden">
            <ParticleWave
              mode={
                (orbState === 'listening'
                  ? 'listening'
                  : orbState === 'processing'
                    ? 'thinking'
                    : orbState === 'speaking'
                      ? 'speaking'
                      : 'idle') as ParticleWaveMode
              }
              resolvedTheme={resolvedTheme}
              audioLevel={audioLevel}
              frequencyData={frequencyData}
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span
              className={`w-2 h-2 rounded-full ${
                orbState === 'listening' || orbState === 'speaking'
                  ? 'bg-[#FF5C8D] animate-pulse'
                  : orbState === 'processing'
                    ? 'bg-[#732553] dark:bg-[#E9D8C8] animate-ping'
                    : orbState === 'error'
                      ? 'bg-rose-500'
                      : 'bg-[var(--accent-steel)]'
              }`}
            />
            <span className="font-medium text-[var(--text-primary)] capitalize">
              {orbState.replace('_', ' ')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {orbState === 'listening'
                ? 'Listening to your voice'
                : orbState === 'processing'
                  ? 'Thinking...'
                  : orbState === 'speaking'
                    ? 'Speaking'
                    : orbState === 'action_required'
                      ? 'Confirmation needed'
                      : orbState === 'error'
                        ? 'Please try again'
                        : 'Tap microphone to speak'}
            </span>
          </div>

          {liveInterim && (
            <div className="w-full px-3.5 py-2 rounded-xl bg-[#FF5C8D]/10 border border-[#FF5C8D]/30 text-xs text-[#732553] dark:text-[#E9D8C8] italic">
              “{liveInterim}”
            </div>
          )}

          {micError && (
            <div className="w-full px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2 text-left">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{micError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
            <button
              type="button"
              onClick={handleToggleMic}
              disabled={isSending}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                micActive
                  ? 'bg-rose-600 text-white hover:bg-rose-500'
                  : 'gradient-strawberry-eggplant text-white hover:opacity-95'
              }`}
            >
              {micActive ? (
                <>
                  <MicOff className="w-4 h-4" />
                  Stop Listening
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  Tap to Speak
                </>
              )}
            </button>

            {isSpeakingTts && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-medium border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                Stop Speech
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onUpdateSettings?.({
                  speechOutputEnabled: !settings.speechOutputEnabled,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-[var(--text-secondary)] border border-[var(--border-hairline)] hover:border-[#FF5C8D]/50 transition-colors cursor-pointer"
              title="Toggle voice output"
            >
              {settings.speechOutputEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-[#732553] dark:text-[#FF5C8D]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>{settings.speechOutputEnabled ? 'Voice On' : 'Voice Off'}</span>
            </button>
          </div>
        </section>

        {/* Right: Conversation Stream & Input */}
        <section className="lg:col-span-7 liquid-glass rounded-2xl flex flex-col h-[520px]">
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Live Session
              </h3>
              {sessionId && (
                <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                  #{sessionId.slice(-6)}
                </span>
              )}
            </div>
            {transcript.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTranscript([]);
                  setSessionId(undefined);
                  setPendingConfirmation(false);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                New Session
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {transcript.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto space-y-2">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Ready for your command
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {authUser
                    ? 'Tap the microphone orb or type a message below to manage appointments, search knowledge, or ask FRIDAY.'
                    : 'Sign in to start a live voice or text session with FRIDAY.'}
                </p>
              </div>
            ) : (
              transcript.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user'
                      ? 'items-end'
                      : msg.role === 'system'
                        ? 'items-center'
                        : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-cyan-600 text-white dark:bg-cyan-500 dark:text-slate-950'
                        : msg.role === 'system'
                          ? 'bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs'
                          : 'bg-slate-100 dark:bg-white/[0.06] text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-white/[0.08]'
                    }`}
                  >
                    {msg.content}
                  </div>
                  <div className="mt-1 px-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{msg.timestamp}</span>
                    {msg.intent && (
                      <span className="font-mono-tabular">· {msg.intent}</span>
                    )}
                    {typeof msg.latencyMs === 'number' && (
                      <span className="font-mono-tabular">
                        · {msg.latencyMs}ms
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={transcriptEndRef} />
          </div>

          {/* Sensitive Action Confirmation Bar */}
          {pendingConfirmation && (
            <div className="mx-4 mb-2 px-4 py-3 rounded-xl border border-amber-500/35 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Confirmation required to proceed with this action.</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  value={inlinePin}
                  onChange={(e) => setInlinePin(e.target.value)}
                  placeholder="PIN (if required)"
                  aria-label="Security PIN"
                  className="w-28 px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-[#0f131b] border border-amber-500/30"
                />
                <button
                  type="button"
                  onClick={() => sendCommand('Confirm', true)}
                  disabled={isSending}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-500 cursor-pointer disabled:opacity-50"
                >
                  Confirm Action
                </button>
              </div>
            </div>
          )}

          {/* Text Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendCommand(inputValue);
            }}
            className="p-4 border-t border-slate-200/80 dark:border-white/[0.08] flex items-center gap-2.5"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={
                authUser
                  ? 'Ask FRIDAY to schedule, check availability, or search knowledge...'
                  : 'Sign in to chat with FRIDAY...'
              }
              aria-label="Command input"
              className="flex-1 px-4 py-2.5 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isSending}
              aria-label="Send command"
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 transition-colors cursor-pointer disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </section>
      </div>

      {/* Personal Bento: Quick Actions, Upcoming Appointments & Recent Conversations */}
      {mode === 'dashboard' && authUser && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Quick Actions */}
          <section className="lg:col-span-4 liquid-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#732553] dark:text-[#FF5C8D]" />
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                Quick Actions
              </h3>
            </div>
            <div className="space-y-2">
              {[
                {
                  label: 'Give me my daily summary',
                  prompt: 'Give me my daily summary.',
                },
                {
                  label: 'Book an appointment tomorrow',
                  prompt: 'Book an appointment for tomorrow at 4 PM.',
                },
                {
                  label: 'Check my upcoming schedule',
                  prompt: 'What appointments do I have coming up?',
                },
              ].map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => sendCommand(action.prompt)}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/70 hover:border-[#FF5C8D]/60 text-left transition-colors cursor-pointer"
                >
                  <span className="truncate">{action.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#732553] dark:text-[#FF5C8D] shrink-0" />
                </button>
              ))}
            </div>
          </section>

          {/* Upcoming Appointments */}
          <section className="lg:col-span-4 liquid-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#732553] dark:text-[#FF5C8D]" />
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Upcoming Appointments
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="text-xs text-[#732553] dark:text-[#FF5C8D] hover:underline cursor-pointer"
              >
                Manage
              </button>
            </div>
            {metricsLoading ? (
              <p className="text-xs text-[var(--text-muted)] py-4">
                Loading appointments...
              </p>
            ) : pendingAppointments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4">
                No upcoming appointments yet. Ask FRIDAY to schedule one anytime.
              </p>
            ) : (
              <div className="space-y-2">
                {pendingAppointments.slice(0, 3).map((appt) => (
                  <div
                    key={appt.id}
                    className="px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/70 text-xs"
                  >
                    <div className="font-medium text-[var(--text-primary)] truncate">
                      {appt.title}
                    </div>
                    <div className="text-[var(--text-muted)] mt-0.5 flex items-center gap-1.5">
                      <Clock className="w-3 h-3" />
                      <span>
                        {appt.appointment_date} · {appt.start_time}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Conversations */}
          <section className="lg:col-span-4 liquid-glass rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#732553] dark:text-[#FF5C8D]" />
                <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  Recent Conversations
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs text-[#732553] dark:text-[#FF5C8D] hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>
            {metricsLoading ? (
              <p className="text-xs text-[var(--text-muted)] py-4">
                Loading conversations...
              </p>
            ) : recentConversations.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4">
                No conversations yet. Say &ldquo;Hey FRIDAY&rdquo; or type a
                message above.
              </p>
            ) : (
              <div className="space-y-2">
                {recentConversations.slice(0, 3).map((conv) => {
                  const preview =
                    conv.messages.find((m) => m.role === 'user')?.content ||
                    'Conversation session';
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => onNavigate('history')}
                      className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/70 hover:border-[#FF5C8D]/50 transition-colors text-xs cursor-pointer"
                    >
                      <div className="font-medium text-[var(--text-primary)] truncate">
                        {preview}
                      </div>
                      <div className="text-[var(--text-muted)] mt-0.5">
                        {new Date(conv.updated_at).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        · {conv.messages.length} messages
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
