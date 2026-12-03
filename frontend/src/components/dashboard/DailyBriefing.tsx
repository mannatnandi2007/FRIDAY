import { Calendar, Play, Sparkles, Square, Volume2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { Appointment, ConversationSession } from '../../types/friday';

interface DailyBriefingProps {
  userName: string;
  appointments: Appointment[];
  conversations: ConversationSession[];
  loading: boolean;
  isSpeaking: boolean;
  speechEnabled: boolean;
  externalTriggerId: number;
  onSpeakText: (text: string) => void;
  onStopSpeaking: () => void;
  onQuickPrompt: (prompt: string) => void;
}

export function buildGroundedDailySummary(
  firstName: string,
  appointments: Appointment[],
  conversations: ConversationSession[],
): { hasData: boolean; text: string; todayCount: number; upcomingCount: number } {
  const todayIso = new Date().toISOString().slice(0, 10);
  const activeAppts = appointments.filter((a) => a.status !== 'cancelled');
  const todayAppts = activeAppts.filter((a) => a.appointment_date === todayIso);
  const upcomingAppts = activeAppts.filter((a) => a.appointment_date >= todayIso);
  const latestConv = conversations[0];
  const lastUserMsg = latestConv?.messages
    ?.slice()
    .reverse()
    .find((m) => m.role === 'user')?.content;

  if (activeAppts.length === 0 && !latestConv) {
    return {
      hasData: false,
      todayCount: 0,
      upcomingCount: 0,
      text: `You have a clear schedule right now, ${firstName}. Whenever you're ready, ask me to book an appointment or start a new conversation.`,
    };
  }

  const parts: string[] = [`Here's your day so far, ${firstName}.`];

  if (todayAppts.length > 0) {
    const first = todayAppts[0];
    parts.push(
      `You have ${todayAppts.length} appointment${todayAppts.length > 1 ? 's' : ''} scheduled for today, starting with "${first.title}" at ${first.start_time}.`,
    );
  } else if (upcomingAppts.length > 0) {
    const next = upcomingAppts[0];
    parts.push(
      `You have no appointments today, and ${upcomingAppts.length} upcoming appointment${upcomingAppts.length > 1 ? 's' : ''} ahead — next is "${next.title}" on ${next.appointment_date} at ${next.start_time}.`,
    );
  } else {
    parts.push('You have no upcoming appointments on your calendar.');
  }

  if (lastUserMsg) {
    const clipped =
      lastUserMsg.length > 72 ? `${lastUserMsg.slice(0, 69)}...` : lastUserMsg;
    parts.push(`Your last conversation was about "${clipped}".`);
  }

  return {
    hasData: true,
    todayCount: todayAppts.length,
    upcomingCount: upcomingAppts.length,
    text: parts.join(' '),
  };
}

export function DailyBriefing({
  userName,
  appointments,
  conversations,
  loading,
  isSpeaking,
  speechEnabled,
  externalTriggerId,
  onSpeakText,
  onStopSpeaking,
  onQuickPrompt,
}: DailyBriefingProps) {
  const firstName = userName.trim().split(/\s+/)[0] || 'there';
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [summaryHasData, setSummaryHasData] = useState(true);

  const generateSummary = useCallback(
    (autoSpeak = true) => {
      const result = buildGroundedDailySummary(
        firstName,
        appointments,
        conversations,
      );
      setSummaryText(result.text);
      setSummaryHasData(result.hasData);
      if (autoSpeak && speechEnabled) {
        onSpeakText(result.text);
      }
    },
    [appointments, conversations, firstName, onSpeakText, speechEnabled],
  );

  // Triggered when user asks for daily summary via voice or text
  useEffect(() => {
    if (externalTriggerId > 0) {
      generateSummary(true);
    }
  }, [externalTriggerId, generateSummary]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const activeAppts = appointments.filter((a) => a.status !== 'cancelled');
  const todayCount = activeAppts.filter((a) => a.appointment_date === todayIso).length;

  return (
    <section className="liquid-glass rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl gradient-strawberry-eggplant text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
              Your Day with FRIDAY
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              {loading
                ? 'Checking your schedule and recent conversations...'
                : `${todayCount} today · ${activeAppts.length} upcoming · ${conversations.length} conversation${conversations.length === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => generateSummary(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold gradient-strawberry-eggplant text-white hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Generate Daily Summary</span>
          </button>

          {summaryText && (
            <>
              <button
                type="button"
                onClick={() => onSpeakText(summaryText)}
                aria-label="Replay daily summary"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-[var(--border-strong)] bg-[var(--bg-surface-solid)] hover:border-[#FF5C8D] transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#732553] dark:text-[#FF5C8D]" />
                <span>Replay</span>
              </button>

              {isSpeaking && (
                <button
                  type="button"
                  onClick={onStopSpeaking}
                  aria-label="Stop speaking"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300 cursor-pointer"
                >
                  <Square className="w-3 h-3" />
                  <span>Stop Speaking</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {summaryText ? (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/80 p-4 space-y-3">
          <div className="flex items-center gap-2 text-[11px] font-mono-tabular uppercase tracking-[0.18em] text-[#732553] dark:text-[#FF5C8D]">
            <Volume2 className="w-3.5 h-3.5" />
            <span>{isSpeaking ? 'Speaking Summary' : 'Daily Briefing'}</span>
          </div>
          <p className="text-sm text-[var(--text-primary)] leading-relaxed">
            {summaryText}
          </p>
          {!summaryHasData && (
            <button
              type="button"
              onClick={() =>
                onQuickPrompt('Help me schedule an appointment for tomorrow')
              }
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#732553] dark:text-[#FF5C8D] hover:underline cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Schedule your first appointment</span>
            </button>
          )}
        </div>
      ) : (
        <p className="text-xs text-[var(--text-secondary)]">
          Tap <span className="font-semibold">Generate Daily Summary</span>,
          type &ldquo;Give me my daily summary&rdquo;, or say &ldquo;Hey
          FRIDAY, give me my daily summary&rdquo; for a spoken overview of your
          day.
        </p>
      )}
    </section>
  );
}
