import {
  AlertTriangle,
  Check,
  CheckCircle2,
  FlaskConical,
  History,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  AuthRequiredView,
  EmptyStateView,
  ErrorStateView,
  LoadingSkeleton,
} from '../components/StateViews';
import { evolutionApi } from '../services/api/evolution.api';
import type {
  AgentConfigVersion,
  AuthUserProfile,
  FailureRecord,
  ImprovementProposal,
  ViewLoadState,
} from '../types/friday';

interface EvolutionLabPageProps {
  authUser: AuthUserProfile | null;
  onOpenAuth: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function EvolutionLabPage({
  authUser,
  onOpenAuth,
  onNotify,
}: EvolutionLabPageProps) {
  const [failures, setFailures] = useState<FailureRecord[]>([]);
  const [proposals, setProposals] = useState<ImprovementProposal[]>([]);
  const [versions, setVersions] = useState<AgentConfigVersion[]>([]);
  const [viewState, setViewState] = useState<ViewLoadState>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  const [analyzing, setAnalyzing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notesByProposal, setNotesByProposal] = useState<
    Record<string, string>
  >({});

  const [approveTarget, setApproveTarget] =
    useState<ImprovementProposal | null>(null);
  const [rollbackTarget, setRollbackTarget] = useState<string | null>(null);

  const loadEvolution = useCallback(async () => {
    if (!authUser) return;
    setViewState('loading');
    setErrorMsg('');
    try {
      const [failList, propList, verList] = await Promise.all([
        evolutionApi.listFailures(),
        evolutionApi.listProposals(),
        evolutionApi.listVersions(),
      ]);
      setFailures(failList);
      setProposals(propList);
      setVersions(verList);
      setViewState('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load Evolution Lab data.',
      );
      setViewState('error');
    }
  }, [authUser]);

  useEffect(() => {
    loadEvolution();
  }, [loadEvolution]);

  const failureClusters = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of failures) {
      counts.set(f.failure_type, (counts.get(f.failure_type) || 0) + 1);
    }
    return Array.from(counts.entries()).map(([type, count]) => ({
      type,
      count,
    }));
  }, [failures]);

  const approvalHistory = useMemo(
    () => proposals.filter((p) => p.approval_status !== 'pending'),
    [proposals],
  );

  if (!authUser) {
    return (
      <AuthRequiredView
        title="Sign in to access Evolution Lab"
        description="Review failure clusters, inspect regression-validated improvement proposals, and manage approved configuration versions."
        onSignIn={onOpenAuth}
      />
    );
  }

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const proposal = await evolutionApi.analyzeFailures();
      onNotify(
        'success',
        `Generated proposal "${proposal.title}" for review.`,
      );
      await loadEvolution();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Failure analysis failed.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirmApprove = async () => {
    if (!approveTarget) return;
    setBusyId(approveTarget.id);
    try {
      const updated = await evolutionApi.approveProposal(
        approveTarget.id,
        notesByProposal[approveTarget.id] || '',
      );
      onNotify(
        'success',
        `Approved proposal "${updated.title}" and activated version ${updated.version}.`,
      );
      setApproveTarget(null);
      await loadEvolution();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Approval failed.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (proposal: ImprovementProposal) => {
    setBusyId(proposal.id);
    try {
      await evolutionApi.rejectProposal(
        proposal.id,
        notesByProposal[proposal.id] || '',
      );
      onNotify('info', `Rejected proposal "${proposal.title}".`);
      await loadEvolution();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Rejection failed.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackTarget) return;
    setBusyId(rollbackTarget);
    try {
      const restored = await evolutionApi.rollback(rollbackTarget);
      onNotify(
        'success',
        `Configuration rolled back to version ${restored.version}.`,
      );
      setRollbackTarget(null);
      await loadEvolution();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Rollback failed.',
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Evolution Lab
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Human-in-the-loop failure clustering, regression validation, and
            configuration versioning. Changes require explicit approval.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAnalyze}
          disabled={analyzing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4" />
          {analyzing ? 'Analyzing Failures...' : 'Analyze Failure Clusters'}
        </button>
      </div>

      {viewState === 'loading' && <LoadingSkeleton rows={4} />}
      {viewState === 'error' && (
        <ErrorStateView message={errorMsg} onRetry={loadEvolution} />
      )}

      {viewState === 'ready' && (
        <div className="space-y-6">
          {/* 1. Failure Clusters & Records */}
          <section className="liquid-glass rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Failure Analysis & Clusters ({failures.length} records)
                </h3>
              </div>
            </div>

            {failures.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                No sanitized failure records logged yet.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {failureClusters.map((c) => (
                    <div
                      key={c.type}
                      className="px-3 py-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10 text-xs flex items-center gap-2"
                    >
                      <span className="font-medium text-amber-900 dark:text-amber-200">
                        {c.type}
                      </span>
                      <span className="font-mono-tabular font-semibold text-amber-700 dark:text-amber-300">
                        {c.count}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06] max-h-56 overflow-y-auto">
                  {failures.slice(0, 10).map((f) => (
                    <div key={f.id} className="py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                          {f.failure_type} · {f.user_intent}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {new Date(f.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">
                        Expected: {f.expected_result} | Actual:{' '}
                        {f.actual_result}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* 2. Improvement Proposals & Regression Validation */}
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Improvement Proposals & Regression Results
              </h3>
            </div>

            {proposals.length === 0 ? (
              <EmptyStateView
                title="No improvement proposals yet"
                description="Click 'Analyze Failure Clusters' above to cluster logged failures and generate a regression-tested configuration proposal."
              />
            ) : (
              <div className="space-y-4">
                {proposals.map((prop) => {
                  const isPending = prop.approval_status === 'pending';
                  return (
                    <div
                      key={prop.id}
                      className="liquid-glass rounded-2xl p-6 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                              {prop.title}
                            </h4>
                            <span className="font-mono-tabular text-xs px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/[0.08]">
                              {prop.version}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Cluster: {prop.failure_cluster} · Validation:{' '}
                            <span className="font-medium text-cyan-700 dark:text-cyan-300">
                              {prop.validation_status}
                            </span>
                          </p>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${
                            prop.approval_status === 'approved'
                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : prop.approval_status === 'rejected'
                                ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {prop.approval_status}
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {prop.description}
                      </p>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] p-4">
                          <div className="text-xs font-semibold mb-2">
                            Proposed Configuration Change
                          </div>
                          <pre className="text-[11px] font-mono-tabular text-slate-700 dark:text-slate-300 overflow-x-auto whitespace-pre-wrap">
                            {JSON.stringify(prop.proposed_change, null, 2)}
                          </pre>
                        </div>

                        <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] p-4 space-y-2">
                          <div className="text-xs font-semibold">
                            Generated Regression Tests (
                            {prop.generated_tests.length})
                          </div>
                          {prop.generated_tests.length === 0 ? (
                            <p className="text-xs text-slate-500">
                              No regression cases attached.
                            </p>
                          ) : (
                            <div className="space-y-1.5 max-h-40 overflow-y-auto">
                              {prop.generated_tests.map((t, i) => (
                                <div
                                  key={i}
                                  className="text-xs flex items-center justify-between gap-2"
                                >
                                  <span className="truncate">
                                    {t.name || t.description || `Case #${i + 1}`}
                                  </span>
                                  {typeof t.passed === 'boolean' && (
                                    <span
                                      className={
                                        t.passed
                                          ? 'text-emerald-600 dark:text-emerald-400'
                                          : 'text-rose-600 dark:text-rose-400'
                                      }
                                    >
                                      {t.passed ? 'Pass' : 'Fail'}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {isPending && (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-slate-200/80 dark:border-white/[0.08]">
                          <input
                            type="text"
                            value={notesByProposal[prop.id] || ''}
                            onChange={(e) =>
                              setNotesByProposal((prev) => ({
                                ...prev,
                                [prop.id]: e.target.value,
                              }))
                            }
                            placeholder="Operator review note (optional)..."
                            aria-label="Operator review note"
                            className="flex-1 px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === prop.id}
                              onClick={() => handleReject(prop)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={busyId === prop.id}
                              onClick={() => setApproveTarget(prop)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve & Activate
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Configuration Versions & Rollback + Approval History */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 liquid-glass rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Configuration Versions & Rollback
                </h3>
              </div>

              {versions.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No configuration versions recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {versions.map((ver) => (
                    <div
                      key={ver.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular font-semibold text-slate-900 dark:text-white">
                            {ver.version}
                          </span>
                          {ver.active && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="w-3 h-3" />
                              Active
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                          Approved by {ver.approved_by} ·{' '}
                          {new Date(ver.created_at).toLocaleString()}
                        </div>
                      </div>

                      {!ver.active && (
                        <button
                          type="button"
                          onClick={() => setRollbackTarget(ver.version)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Rollback
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 liquid-glass rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Approval History
                </h3>
              </div>

              {approvalHistory.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No reviewed proposals yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {approvalHistory.map((item) => (
                    <div key={item.id} className="py-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900 dark:text-white truncate">
                          {item.title}
                        </span>
                        <span className="capitalize font-medium">
                          {item.approval_status}
                        </span>
                      </div>
                      {item.operator_note && (
                        <p className="text-slate-500 dark:text-slate-400">
                          Note: {item.operator_note}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Confirm Approve & Activate */}
      <ConfirmDialog
        open={Boolean(approveTarget)}
        title="Activate Configuration Proposal"
        description={
          approveTarget
            ? `Approve "${approveTarget.title}" and activate configuration version ${approveTarget.version}?`
            : ''
        }
        confirmLabel="Approve & Activate"
        tone="primary"
        busy={Boolean(approveTarget && busyId === approveTarget.id)}
        onConfirm={handleConfirmApprove}
        onCancel={() => setApproveTarget(null)}
      />

      {/* Confirm Rollback */}
      <ConfirmDialog
        open={Boolean(rollbackTarget)}
        title="Confirm Configuration Rollback"
        description={
          rollbackTarget
            ? `Roll back active FRIDAY configuration to version ${rollbackTarget}?`
            : ''
        }
        confirmLabel="Confirm Rollback"
        tone="warning"
        busy={Boolean(rollbackTarget && busyId === rollbackTarget)}
        onConfirm={handleConfirmRollback}
        onCancel={() => setRollbackTarget(null)}
      />
    </div>
  );
}
