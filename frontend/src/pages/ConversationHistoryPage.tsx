import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  MessageSquare,
  Search,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AuthRequiredView,
  EmptyStateView,
  ErrorStateView,
  LoadingSkeleton,
} from '../components/StateViews';
import { analyticsApi } from '../services/api/analytics.api';
import { chatApi } from '../services/api/chat.api';
import type {
  AuthUserProfile,
  ConversationSession,
  EscalationRecord,
  NavPageId,
  ViewLoadState,
} from '../types/friday';

interface ConversationHistoryPageProps {
  authUser: AuthUserProfile | null;
  onOpenAuth: () => void;
  onNavigate: (page: NavPageId) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

function getDateGroupLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function ConversationHistoryPage({
  authUser,
  onOpenAuth,
  onNavigate,
  onNotify,
}: ConversationHistoryPageProps) {
  const [sessions, setSessions] = useState<ConversationSession[]>([]);
  const [escalations, setEscalations] = useState<EscalationRecord[]>([]);
  const [viewState, setViewState] = useState<ViewLoadState>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null,
  );
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!authUser) return;
    setViewState('loading');
    setErrorMsg('');
    try {
      const [convos, escs] = await Promise.all([
        chatApi.listHistory(),
        analyticsApi.listEscalations(),
      ]);
      setSessions(convos);
      setEscalations(escs);
      if (convos.length > 0) {
        setSelectedSessionId((prev) =>
          prev && convos.some((c) => c.session_id === prev)
            ? prev
            : convos[0].session_id,
        );
        setViewState('ready');
      } else {
        setViewState('empty');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to fetch conversation history.',
      );
      setViewState('error');
    }
  }, [authUser]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const escalationBySession = useMemo(() => {
    const map = new Map<string, EscalationRecord>();
    for (const esc of escalations) {
      map.set(esc.session_id, esc);
    }
    return map;
  }, [escalations]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) => {
      if (s.session_id.toLowerCase().includes(q)) return true;
      if (s.language.toLowerCase().includes(q)) return true;
      return s.messages.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [sessions, searchQuery]);

  const grouped = useMemo(() => {
    const groups: Array<{ label: string; items: ConversationSession[] }> = [];
    const map = new Map<string, ConversationSession[]>();
    for (const s of filtered) {
      const label = getDateGroupLabel(s.updated_at || s.started_at);
      if (!map.has(label)) {
        const arr: ConversationSession[] = [];
        map.set(label, arr);
        groups.push({ label, items: arr });
      }
      map.get(label)!.push(s);
    }
    return groups;
  }, [filtered]);

  const selectedSession =
    filtered.find((s) => s.session_id === selectedSessionId) ||
    filtered[0] ||
    null;

  const selectedEscalation = selectedSession
    ? escalationBySession.get(selectedSession.session_id)
    : undefined;

  if (!authUser) {
    return (
      <AuthRequiredView
        title="Sign in to view Conversation History"
        description="Access your persisted voice and text transcripts, tool execution events, and escalation records."
        onSignIn={onOpenAuth}
      />
    );
  }

  const handleMarkReviewed = async (escalationId: string) => {
    setReviewingId(escalationId);
    try {
      const updated = await analyticsApi.reviewEscalation(escalationId);
      setEscalations((prev) =>
        prev.map((e) => (e.id === updated.id ? updated : e)),
      );
      onNotify('success', 'Escalation marked as reviewed.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Unable to update escalation.',
      );
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Conversation Archive
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Persisted interactions, tool events, and escalation status.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search transcripts or session ID..."
            aria-label="Search conversations"
            className="w-full pl-10 pr-4 py-2 rounded-xl text-sm bg-white/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
          />
        </div>
      </div>

      {viewState === 'loading' && <LoadingSkeleton rows={4} />}
      {viewState === 'error' && (
        <ErrorStateView message={errorMsg} onRetry={loadHistory} />
      )}
      {viewState === 'empty' && (
        <EmptyStateView
          title="No conversations recorded yet"
          description="Start a voice or text conversation with FRIDAY in the Command Center to build your searchable archive."
          actionLabel="Open Command Center"
          onAction={() => onNavigate('command')}
        />
      )}

      {viewState === 'ready' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Grouped Session List */}
          <div className="lg:col-span-5 space-y-5">
            {grouped.length === 0 ? (
              <EmptyStateView
                title="No matching conversations"
                description="Try a different search keyword."
                actionLabel="Clear Search"
                onAction={() => setSearchQuery('')}
              />
            ) : (
              grouped.map((group) => (
                <div key={group.label} className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 px-1">
                    {group.label}
                  </div>
                  {group.items.map((session) => {
                    const isSelected =
                      selectedSession?.session_id === session.session_id;
                    const esc = escalationBySession.get(session.session_id);
                    const firstUserMsg = session.messages.find(
                      (m) => m.role === 'user',
                    );
                    return (
                      <button
                        key={session.id}
                        type="button"
                        onClick={() => setSelectedSessionId(session.session_id)}
                        className={`w-full text-left liquid-glass rounded-2xl p-4 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-cyan-500/50 bg-cyan-500/[0.06]'
                            : 'hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular text-xs font-medium text-cyan-700 dark:text-cyan-300">
                            #{session.session_id.slice(-8)}
                          </span>
                          <div className="flex items-center gap-2">
                            {esc && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                                <AlertTriangle className="w-3 h-3" />
                                Escalated
                              </span>
                            )}
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                              {session.status}
                            </span>
                          </div>
                        </div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white mt-1.5 line-clamp-2">
                          {firstUserMsg?.content || 'Conversation session'}
                        </p>
                        <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(session.started_at).toLocaleTimeString(
                              [],
                              { hour: '2-digit', minute: '2-digit' },
                            )}
                          </span>
                          <span>· {session.messages.length} messages</span>
                          <span>· {session.language}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Detail View */}
          <div className="lg:col-span-7">
            {selectedSession ? (
              <div className="liquid-glass rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-white/[0.08]">
                  <div>
                    <div className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        Session #{selectedSession.session_id.slice(-8)}
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Started{' '}
                      {new Date(selectedSession.started_at).toLocaleString()} ·{' '}
                      {selectedSession.language}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-white/[0.06] capitalize">
                    <CheckCircle2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    {selectedSession.status}
                  </span>
                </div>

                {selectedEscalation && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                        <AlertTriangle className="w-4 h-4" />
                        <span>
                          Escalation ({selectedEscalation.priority} priority)
                        </span>
                      </div>
                      {selectedEscalation.status !== 'reviewed' ? (
                        <button
                          type="button"
                          disabled={reviewingId === selectedEscalation.id}
                          onClick={() =>
                            handleMarkReviewed(selectedEscalation.id)
                          }
                          className="px-3 py-1 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-500 cursor-pointer disabled:opacity-50"
                        >
                          {reviewingId === selectedEscalation.id
                            ? 'Updating...'
                            : 'Mark Reviewed'}
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                          Reviewed
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-amber-900 dark:text-amber-100">
                      {selectedEscalation.reason}
                    </p>
                  </div>
                )}

                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {selectedSession.messages.map((msg, idx) => {
                    const isUser = msg.role === 'user';
                    return (
                      <div
                        key={idx}
                        className={`rounded-2xl p-4 border ${
                          isUser
                            ? 'bg-cyan-500/[0.08] border-cyan-500/20 ml-6'
                            : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200/80 dark:border-white/[0.08] mr-6'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            {isUser ? (
                              <User className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            ) : (
                              <Cpu className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                            )}
                            {isUser ? 'User' : 'FRIDAY'}
                          </span>
                          {msg.timestamp && (
                            <span>
                              {new Date(msg.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                          {msg.content}
                        </p>
                        {msg.tool_events && msg.tool_events.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.06] flex flex-wrap gap-1.5">
                            {msg.tool_events.map((ev, eIdx) => (
                              <span
                                key={eIdx}
                                className="px-2 py-0.5 rounded-md text-[11px] font-mono-tabular bg-slate-200/70 dark:bg-white/[0.06]"
                              >
                                {ev.tool}: {ev.status}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <EmptyStateView
                title="Select a conversation"
                description="Choose a session on the left to inspect its full transcript."
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
