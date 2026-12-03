import { motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Coins,
  Cpu,
  Gauge,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AnimatedCounter } from '../components/motion/AnimatedCounter';
import {
  STAGGER_CONTAINER_VARIANTS,
  STAGGER_ITEM_VARIANTS,
} from '../components/motion/dashboardVariants';
import {
  AuthRequiredView,
  EmptyStateView,
  ErrorStateView,
  LoadingSkeleton,
} from '../components/StateViews';
import { analyticsApi } from '../services/api/analytics.api';
import type {
  AnalyticsCallRow,
  AnalyticsOverview,
  AuthUserProfile,
  ViewLoadState,
} from '../types/friday';

interface IntelligencePageProps {
  authUser: AuthUserProfile | null;
  resolvedTheme: 'dark' | 'light';
  onOpenAuth: () => void;
}

function formatMetric(
  val: number | null | undefined,
  suffix = '',
  unavailableLabel = 'Unavailable',
): string {
  if (val === null || val === undefined) return unavailableLabel;
  return `${val}${suffix}`;
}

export function IntelligencePage({
  authUser,
  resolvedTheme,
  onOpenAuth,
}: IntelligencePageProps) {
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [calls, setCalls] = useState<AnalyticsCallRow[]>([]);
  const [viewState, setViewState] = useState<ViewLoadState>('loading');
  const [errorMsg, setErrorMsg] = useState('');

  const loadAnalytics = useCallback(async () => {
    if (!authUser) return;
    setViewState('loading');
    setErrorMsg('');
    try {
      const [ov, callRows] = await Promise.all([
        analyticsApi.getOverview(),
        analyticsApi.getCalls(),
      ]);
      setOverview(ov);
      setCalls(callRows);
      setViewState('ready');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to fetch analytics data.',
      );
      setViewState('error');
    }
  }, [authUser]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const latencySeries = useMemo(() => {
    return calls
      .filter((c) => typeof c.latency_ms === 'number')
      .slice(0, 20)
      .reverse()
      .map((c, idx) => ({
        label: `#${idx + 1}`,
        latencyMs: Math.round(c.latency_ms as number),
        intent: c.intent,
      }));
  }, [calls]);

  const outcomeSeries = useMemo(() => {
    const counts = {
      resolved: 0,
      failed: 0,
      escalated: 0,
      pending: 0,
    };
    for (const c of calls) {
      if (c.resolution_status === 'resolved') counts.resolved += 1;
      else if (c.resolution_status === 'failed') counts.failed += 1;
      else if (c.resolution_status === 'escalated') counts.escalated += 1;
      else counts.pending += 1;
    }
    return [
      { status: 'Resolved', count: counts.resolved },
      { status: 'Failed', count: counts.failed },
      { status: 'Escalated', count: counts.escalated },
      { status: 'Pending', count: counts.pending },
    ];
  }, [calls]);

  if (!authUser) {
    return (
      <AuthRequiredView
        title="Sign in to view Intelligence Analytics"
        description="Inspect real task completion rates, voice latency, tool execution metrics, and Gemini token usage."
        onSignIn={onOpenAuth}
      />
    );
  }

  const axisColor = resolvedTheme === 'dark' ? '#94a3b8' : '#64748b';
  const gridColor =
    resolvedTheme === 'dark'
      ? 'rgba(255,255,255,0.06)'
      : 'rgba(15,23,42,0.07)';
  const tooltipStyle = {
    backgroundColor: resolvedTheme === 'dark' ? '#11151d' : '#ffffff',
    borderColor:
      resolvedTheme === 'dark'
        ? 'rgba(255,255,255,0.12)'
        : 'rgba(15,23,42,0.12)',
    borderRadius: '12px',
    fontSize: '12px',
    color: resolvedTheme === 'dark' ? '#f1f5f9' : '#0f172a',
  };

  const escalationRate =
    overview && overview.total_calls > 0
      ? `${((overview.escalated_interactions / overview.total_calls) * 100).toFixed(1)}%`
      : 'Unavailable';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Operational Intelligence
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live telemetry aggregated from recorded interactions and tool
            executions.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {viewState === 'loading' && <LoadingSkeleton rows={4} />}
      {viewState === 'error' && (
        <ErrorStateView message={errorMsg} onRetry={loadAnalytics} />
      )}

      {viewState === 'ready' && overview && (
        <>
          {/* Primary KPI Grid */}
          <motion.div
            variants={STAGGER_CONTAINER_VARIANTS}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-2 md:grid-cols-4 gap-4"
          >
            <motion.div
              variants={STAGGER_ITEM_VARIANTS}
              className="liquid-glass rounded-2xl p-5"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Total Interactions</span>
                <Activity className="w-4 h-4 text-[#732553] dark:text-[#FF5C8D]" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                <AnimatedCounter value={overview.total_calls} />
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {overview.total_conversations} sessions
              </div>
            </motion.div>

            <motion.div
              variants={STAGGER_ITEM_VARIANTS}
              className="liquid-glass rounded-2xl p-5"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Task Completion</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {overview.task_completion_rate_pct !== null &&
                overview.task_completion_rate_pct !== undefined ? (
                  <AnimatedCounter
                    value={overview.task_completion_rate_pct}
                    decimals={1}
                    suffix="%"
                  />
                ) : (
                  'Unavailable'
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {overview.successful_task_completions} resolved ·{' '}
                {overview.failed_tasks} failed
              </div>
            </motion.div>

            <motion.div
              variants={STAGGER_ITEM_VARIANTS}
              className="liquid-glass rounded-2xl p-5"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Escalation Rate</span>
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {overview.total_calls > 0 ? (
                  <AnimatedCounter
                    value={
                      (overview.escalated_interactions / overview.total_calls) *
                      100
                    }
                    decimals={1}
                    suffix="%"
                  />
                ) : (
                  escalationRate
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {overview.escalated_interactions} total escalations
              </div>
            </motion.div>

            <motion.div
              variants={STAGGER_ITEM_VARIANTS}
              className="liquid-glass rounded-2xl p-5"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Average Latency</span>
                <Gauge className="w-4 h-4 text-[#732553] dark:text-[#FF5C8D]" />
              </div>
              <div className="mt-2 font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
                {overview.average_latency_ms !== null &&
                overview.average_latency_ms !== undefined ? (
                  <AnimatedCounter
                    value={Math.round(overview.average_latency_ms)}
                    suffix="ms"
                  />
                ) : (
                  'Unavailable'
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                P95:{' '}
                {overview.p95_latency_ms !== null
                  ? `${Math.round(overview.p95_latency_ms)}ms`
                  : 'Unavailable (<5 samples)'}
              </div>
            </motion.div>
          </motion.div>

          {/* Secondary Telemetry Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="liquid-glass rounded-2xl p-5 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Avg Tool Execution
                </div>
                <div className="mt-1 font-mono-tabular text-lg font-semibold text-slate-900 dark:text-white">
                  {formatMetric(
                    overview.average_tool_latency_ms !== null
                      ? Math.round(overview.average_tool_latency_ms)
                      : null,
                    'ms',
                  )}
                </div>
              </div>
              <Wrench className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            </div>

            <div className="liquid-glass rounded-2xl p-5 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Gemini Token Usage
                </div>
                <div className="mt-1 font-mono-tabular text-lg font-semibold text-slate-900 dark:text-white">
                  {overview.total_token_usage !== null
                    ? overview.total_token_usage.toLocaleString()
                    : 'Unavailable'}
                </div>
              </div>
              <Cpu className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            </div>

            <div className="liquid-glass rounded-2xl p-5 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Estimated API Cost
                </div>
                <div className="mt-1 font-mono-tabular text-lg font-semibold text-slate-900 dark:text-white">
                  {overview.estimated_cost_usd !== null
                    ? `$${overview.estimated_cost_usd.toFixed(4)}`
                    : 'Unavailable'}
                </div>
              </div>
              <Coins className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            </div>
          </div>

          {/* Charts */}
          {calls.length === 0 ? (
            <EmptyStateView
              title="No interaction telemetry yet"
              description="Interact with FRIDAY in the Command Center to record real latency, token usage, and outcome distributions."
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 liquid-glass rounded-2xl p-6 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Response Latency (Recent Calls)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    End-to-end processing latency in milliseconds.
                  </p>
                </div>
                {latencySeries.length === 0 ? (
                  <p className="text-xs text-slate-500 py-12 text-center">
                    No latency samples recorded yet.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={latencySeries}>
                        <CartesianGrid
                          stroke={gridColor}
                          strokeDasharray="3 3"
                        />
                        <XAxis
                          dataKey="label"
                          stroke={axisColor}
                          fontSize={11}
                        />
                        <YAxis
                          stroke={axisColor}
                          fontSize={11}
                          unit="ms"
                        />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Area
                          type="monotone"
                          dataKey="latencyMs"
                          name="Latency (ms)"
                          stroke="#22d3ee"
                          fill="#22d3ee"
                          fillOpacity={0.16}
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 liquid-glass rounded-2xl p-6 space-y-4">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Resolution Outcomes
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Distribution across recorded interactions.
                  </p>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={outcomeSeries}>
                      <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="status"
                        stroke={axisColor}
                        fontSize={11}
                      />
                      <YAxis
                        stroke={axisColor}
                        fontSize={11}
                        allowDecimals={false}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar
                        dataKey="count"
                        name="Interactions"
                        fill="#0891b2"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
