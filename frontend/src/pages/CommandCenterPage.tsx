import {
  Activity,
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioWaveform } from '../components/AudioWaveform';
import { FridayOrb } from '../components/FridayOrb';
import { analyticsApi } from '../services/api/analytics.api';
import { appointmentsApi } from '../services/api/appointments.api';
import { chatApi } from '../services/api/chat.api';
import { ApiClientError } from '../services/api/client';
import type {
  AnalyticsCallRow,
  AnalyticsOverview,
  Appointment,
  AssistantSettings,
  AuthUserProfile,
  BackendHealthStatus,
  NavPageId,
  OrbState,
  TranscriptMessage,
} from '../types/friday';

interface CommandCenterPageProps {
  settings: AssistantSettings;
  authUser: AuthUserProfile | null;
  health: BackendHealthStatus | null;
  healthError: boolean;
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
  if (settings.languagePreference === 'Hinglish' || settings.hinglishMode) {
    return 'en-IN';
  }
  return 'en-US';
}

export function CommandCenterPage({
  settings,
  authUser,
  health,
  healthError,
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
  const [lastToolStatus, setLastToolStatus] = useState<string | null>(null);

  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [pendingAppointments, setPendingAppointments] = useState<Appointment[]>(
    [],
  );
  const [recentCalls, setRecentCalls] = useState<AnalyticsCallRow[]>([]);
  const [metricsLoading, setMetricsLoading] = useState(false);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const rafRef = useRef<number>(0);

  // Live clock
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Load real dashboard metrics & recent activity when authenticated
  const loadDashboardData = useCallback(async () => {
    if (!authUser) {
      setOverview(null);
      setPendingAppointments([]);
      setRecentCalls([]);
      return;
    }
    setMetricsLoading(true);
    try {
      const [ov, appts, calls] = await Promise.all([
        analyticsApi.getOverview(),
        appointmentsApi.list(),
        analyticsApi.getCalls(),
      ]);
      setOverview(ov);
      setPendingAppointments(
        appts.filter((a) => a.status !== 'cancelled'),
      );
      setRecentCalls(calls.slice(0, 5));
    } catch {
      // Keep metrics empty if unavailable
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
    (text: string, requiresConfirmation: boolean) => {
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
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = settings.speakingRate;
      utterance.lang = resolveSpeechLang(settings);
      if (settings.browserVoiceUri) {
        const voices = window.speechSynthesis.getVoices();
        const match = voices.find((v) => v.voiceURI === settings.browserVoiceUri);
        if (match) utterance.voice = match;
      }
      utterance.onstart = () => {
        setIsSpeakingTts(true);
        setOrbState('speaking');
        setAudioLevel(0.65);
      };
      utterance.onend = () => {
        setIsSpeakingTts(false);
        setOrbState(requiresConfirmation ? 'action_required' : 'idle');
        setAudioLevel(0);
      };
      utterance.onerror = () => {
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
      setLastToolStatus(null);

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

        if (res.action_status && res.action_status !== 'none') {
          setLastToolStatus(`${res.intent} · ${res.action_status}`);
        }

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
        const msg =
          err instanceof ApiClientError
            ? err.message
            : 'Unable to reach FRIDAY backend.';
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

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setOrbState('error');
      setMicError('Microphone capture is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const audioCtx = new AudioContext();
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

      const SpeechCtor =
        (
          window as unknown as {
            SpeechRecognition?: new () => BrowserSpeechRecognition;
            webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
          }
        ).SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
          }
        ).webkitSpeechRecognition;

      if (SpeechCtor) {
        const recognition = new SpeechCtor();
        recognition.lang = resolveSpeechLang(settings);
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.continuous = false;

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
          setLiveInterim(interim);
          if (finalText.trim()) {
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
          if (event.error !== 'no-speech' && event.error !== 'aborted') {
            setMicError(`Voice recognition error: ${event.error}`);
            setOrbState('error');
          }
          stopMicrophoneCapture();
        };

        recognition.onend = () => {
          stopMicrophoneCapture();
        };

        recognitionRef.current = recognition;
        recognition.start();
      } else {
        setMicError(
          'Live speech-to-text is unavailable in this browser. Type your command below.',
        );
      }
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
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            {getGreeting(now.getHours())}
            {authUser ? `, ${authUser.name.split(' ')[0]}` : ''}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {formattedDate} · {formattedTime} · {settings.languagePreference}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.03] text-xs font-medium">
            <span
              className={`w-2 h-2 rounded-full ${
                healthError
                  ? 'bg-rose-500'
                  : !health
                    ? 'bg-slate-400 animate-pulse'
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Sign In
            </button>
          )}
        </div>
      </section>

      {/* Main Voice Orb + Transcript Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Central Voice Control */}
        <section className="lg:col-span-5 liquid-glass rounded-2xl p-6 flex flex-col items-center text-center space-y-5">
          <FridayOrb
            state={orbState}
            audioLevel={audioLevel}
            onClick={handleToggleMic}
            disabled={isSending}
          />

          <AudioWaveform
            state={orbState}
            audioLevel={audioLevel}
            frequencyData={frequencyData}
          />

          {liveInterim && (
            <div className="w-full px-3.5 py-2 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-xs text-cyan-800 dark:text-cyan-200 italic">
              “{liveInterim}”
            </div>
          )}

          {micError && (
            <div className="w-full px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2 text-left">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{micError}</span>
            </div>
          )}

          {lastToolStatus && (
            <div className="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
              <span>Tool Execution</span>
              <span className="font-mono-tabular text-cyan-700 dark:text-cyan-300">
                {lastToolStatus}
              </span>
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
                  : 'bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400'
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

            <span
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-white/10"
              title="Speech output status"
            >
              {settings.speechOutputEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span>
                {settings.speechOutputEnabled ? 'Voice On' : 'Muted'}
              </span>
            </span>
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
                  setLastToolStatus(null);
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

      {/* Live Metrics Strip */}
      <section aria-label="Operational metrics">
        {!authUser ? (
          <div className="liquid-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Sign in to view live conversation counts, resolved tasks, pending
              appointments, and escalations.
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-2 rounded-xl text-xs font-medium border border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
            >
              Sign In
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="liquid-glass rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Total Conversations</span>
                <MessageSquare className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {metricsLoading ? '—' : (overview?.total_conversations ?? 0)}
              </div>
            </div>

            <div className="liquid-glass rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Resolved Tasks</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {metricsLoading
                  ? '—'
                  : (overview?.successful_task_completions ?? 0)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('appointments')}
              className="liquid-glass rounded-2xl p-5 text-left hover:border-cyan-500/35 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Active Appointments</span>
                <Calendar className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {metricsLoading ? '—' : pendingAppointments.length}
              </div>
            </button>

            <div className="liquid-glass rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Escalations</span>
                <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {metricsLoading ? '—' : (overview?.escalated_interactions ?? 0)}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Recent Activity */}
      {authUser && (
        <section className="liquid-glass rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Recent Activity
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs text-cyan-700 dark:text-cyan-300 hover:underline cursor-pointer"
            >
              View History
            </button>
          </div>

          {recentCalls.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
              No recorded interactions yet. Start a conversation above to see
              live activity.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {recentCalls.map((call) => (
                <div
                  key={call.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {call.transcript || 'Voice / Chat Interaction'}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                      <Clock className="w-3 h-3" />
                      <span>
                        {new Date(call.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <span className="font-mono-tabular">· {call.intent}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {typeof call.latency_ms === 'number' && (
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                        {Math.round(call.latency_ms)}ms
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium capitalize ${
                        call.resolution_status === 'resolved'
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : call.resolution_status === 'escalated'
                            ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                            : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {call.resolution_status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
