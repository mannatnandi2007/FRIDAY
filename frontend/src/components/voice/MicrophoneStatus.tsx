import { Mic, MicOff, PauseCircle, ShieldAlert } from 'lucide-react';
import type { WakeWordStatus } from '../../hooks/useWakeWord';

interface MicrophoneStatusProps {
  wakeWordEnabled: boolean;
  status: WakeWordStatus;
  onToggleWakeWord: () => void;
  errorDetail?: string | null;
}

const STATUS_COPY: Record<
  WakeWordStatus,
  { label: string; tone: 'active' | 'paused' | 'warn' | 'off' }
> = {
  off: { label: 'Wake Word Off', tone: 'off' },
  requesting_permission: { label: 'Requesting Mic...', tone: 'paused' },
  listening_wake: { label: 'Listening: "Hey FRIDAY"', tone: 'active' },
  paused_hidden: { label: 'Paused (Tab Hidden)', tone: 'paused' },
  paused_speaking: { label: 'Paused (Speaking)', tone: 'paused' },
  capturing_command: { label: 'Listening for Command...', tone: 'active' },
  permission_denied: { label: 'Mic Permission Denied', tone: 'warn' },
  unsupported: { label: 'Browser Unsupported', tone: 'warn' },
  error: { label: 'Mic Unavailable', tone: 'warn' },
};

export function MicrophoneStatus({
  wakeWordEnabled,
  status,
  onToggleWakeWord,
  errorDetail,
}: MicrophoneStatusProps) {
  const info = STATUS_COPY[status];

  const pillClasses =
    info.tone === 'active'
      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
      : info.tone === 'warn'
        ? 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
        : info.tone === 'paused'
          ? 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300'
          : 'border-[var(--border-hairline)] bg-[var(--bg-surface-solid)] text-[var(--text-muted)]';

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onToggleWakeWord}
        title={
          errorDetail ||
          (wakeWordEnabled
            ? 'Pause "Hey FRIDAY" foreground listening'
            : 'Enable "Hey FRIDAY" foreground wake-phrase listening')
        }
        aria-pressed={wakeWordEnabled}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${pillClasses}`}
      >
        {info.tone === 'active' ? (
          <>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <Mic className="w-3.5 h-3.5" />
          </>
        ) : info.tone === 'warn' ? (
          <ShieldAlert className="w-3.5 h-3.5" />
        ) : info.tone === 'paused' ? (
          <PauseCircle className="w-3.5 h-3.5" />
        ) : (
          <MicOff className="w-3.5 h-3.5" />
        )}
        <span className="hidden sm:inline">{info.label}</span>
      </button>
    </div>
  );
}
