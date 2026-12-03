import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  Plus,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  AuthRequiredView,
  EmptyStateView,
  ErrorStateView,
  LoadingSkeleton,
} from '../components/StateViews';
import { appointmentsApi } from '../services/api/appointments.api';
import type {
  Appointment,
  AppointmentChannel,
  AppointmentStatus,
  AuthUserProfile,
  ViewLoadState,
} from '../types/friday';

interface AppointmentsPageProps {
  authUser: AuthUserProfile | null;
  onOpenAuth: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

function StatusBadge({ status }: { status: AppointmentStatus }) {
  if (status === 'confirmed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Confirmed</span>
      </span>
    );
  }
  if (status === 'rescheduled') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-400">
        <RefreshCw className="w-3.5 h-3.5" />
        <span>Rescheduled</span>
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
        <XCircle className="w-3.5 h-3.5" />
        <span>Cancelled</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
      <Clock className="w-3.5 h-3.5" />
      <span>Scheduled</span>
    </span>
  );
}

function getMonthDays(year: number, monthIndex: number) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const isoDate = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    return { dayNum, isoDate };
  });
  return { firstWeekday, days };
}

export function AppointmentsPage({
  authUser,
  onOpenAuth,
  onNotify,
}: AppointmentsPageProps) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [viewState, setViewState] = useState<ViewLoadState>('loading');
  const [errorMessage, setErrorMessage] = useState('');

  const [displayMode, setDisplayMode] = useState<'split' | 'list' | 'calendar'>(
    'split',
  );
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | AppointmentStatus>(
    'all',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newClientName, setNewClientName] = useState('');
  const [newClientContact, setNewClientContact] = useState('');
  const [newDate, setNewDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [newStart, setNewStart] = useState('11:00');
  const [newEnd, setNewEnd] = useState('11:30');
  const [newChannel, setNewChannel] =
    useState<AppointmentChannel>('Video Bridge');
  const [newDescription, setNewDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [availableSlots, setAvailableSlots] = useState<string[] | null>(null);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(
    null,
  );
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleStart, setRescheduleStart] = useState('');
  const [rescheduleEnd, setRescheduleEnd] = useState('');
  const [reschedulePin, setReschedulePin] = useState('');

  // Cancel dialog
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelPin, setCancelPin] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const fetchAppointments = useCallback(async () => {
    if (!authUser) return;
    setViewState('loading');
    setErrorMessage('');
    try {
      const data = await appointmentsApi.list();
      setAppointments(data);
      if (data.length > 0) {
        setSelectedId((prev) =>
          prev && data.some((a) => a.id === prev) ? prev : data[0].id,
        );
        setViewState('ready');
      } else {
        setViewState('empty');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load appointments.',
      );
      setViewState('error');
    }
  }, [authUser]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments.filter((appt) => {
      if (selectedDate && appt.appointment_date !== selectedDate) return false;
      if (statusFilter !== 'all' && appt.status !== statusFilter) return false;
      if (
        q &&
        !appt.title.toLowerCase().includes(q) &&
        !appt.client_name.toLowerCase().includes(q) &&
        !appt.description.toLowerCase().includes(q) &&
        !appt.confirmation_id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [appointments, selectedDate, statusFilter, searchQuery]);

  const selectedAppointment =
    filtered.find((a) => a.id === selectedId) || filtered[0] || null;

  const calendarData = useMemo(
    () => getMonthDays(calMonth.year, calMonth.month),
    [calMonth.year, calMonth.month],
  );

  const countByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of appointments) {
      if (a.status !== 'cancelled') {
        map.set(a.appointment_date, (map.get(a.appointment_date) || 0) + 1);
      }
    }
    return map;
  }, [appointments]);

  if (!authUser) {
    return (
      <AuthRequiredView
        title="Sign in to manage appointments"
        description="View your calendar, check real-time slot availability, and schedule or reschedule appointments."
        onSignIn={onOpenAuth}
      />
    );
  }

  const handleCheckAvailability = async () => {
    if (!newDate) return;
    try {
      const res = await appointmentsApi.checkAvailability(newDate, newStart);
      setAvailableSlots(res.available_slots.map((s) => s.start_time));
      if (res.requested_slot_available === false) {
        setFormError(
          `Slot ${newStart} on ${newDate} is unavailable. Choose one of the open slots below.`,
        );
      } else {
        setFormError(null);
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Availability check failed.',
      );
    }
  };

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (newTitle.trim().length < 2) {
      setFormError('Please enter a valid appointment title.');
      return;
    }
    if (newEnd <= newStart) {
      setFormError('End time must be after start time.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await appointmentsApi.create({
        title: newTitle.trim(),
        description: newDescription.trim(),
        appointment_date: newDate,
        start_time: newStart,
        end_time: newEnd,
        channel: newChannel,
        client_name: newClientName.trim() || authUser.name,
        client_contact: newClientContact.trim(),
        confirmed: true,
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewDescription('');
      setNewClientName('');
      setNewClientContact('');
      setAvailableSlots(null);
      setSelectedId(created.id);
      onNotify('success', `Appointment "${created.title}" scheduled.`);
      await fetchAppointments();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to create appointment.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openReschedule = (appt: Appointment) => {
    setRescheduleTarget(appt);
    setRescheduleDate(appt.appointment_date);
    setRescheduleStart(appt.start_time);
    setRescheduleEnd(appt.end_time);
    setReschedulePin('');
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    if (rescheduleEnd <= rescheduleStart) {
      onNotify('error', 'End time must be after start time.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await appointmentsApi.reschedule(rescheduleTarget.id, {
        appointment_date: rescheduleDate,
        start_time: rescheduleStart,
        end_time: rescheduleEnd,
        pin: reschedulePin.trim() || undefined,
        confirmed: true,
      });
      setRescheduleTarget(null);
      onNotify(
        'success',
        `Rescheduled "${updated.title}" to ${updated.appointment_date} at ${updated.start_time}.`,
      );
      await fetchAppointments();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Reschedule failed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setSubmitting(true);
    try {
      const updated = await appointmentsApi.cancel(cancelTarget.id, {
        reason: cancelReason.trim() || 'Cancelled by user',
        pin: cancelPin.trim() || undefined,
        confirmed: true,
      });
      setCancelTarget(null);
      setCancelReason('');
      setCancelPin('');
      onNotify('info', `Appointment "${updated.title}" was cancelled.`);
      await fetchAppointments();
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Cancellation failed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const monthLabel = new Date(
    calMonth.year,
    calMonth.month,
    1,
  ).toLocaleDateString([], { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Appointments & Schedule
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {appointments.length} total ·{' '}
            {appointments.filter((a) => a.status !== 'cancelled').length} active
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.05]">
            {(
              [
                { id: 'split', label: 'Both', icon: CalendarIcon },
                { id: 'list', label: 'List', icon: List },
                { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setDisplayMode(mode.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  displayMode === mode.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setAvailableSlots(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Appointment
          </button>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="liquid-glass rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, contact, or confirmation ID..."
            aria-label="Search appointments"
            className="w-full pl-10 pr-4 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            ['all', 'scheduled', 'confirmed', 'rescheduled', 'cancelled'] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium capitalize transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/[0.05] border border-transparent'
              }`}
            >
              {st}
            </button>
          ))}
          {selectedDate && (
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium bg-amber-500/12 text-amber-700 dark:text-amber-300 cursor-pointer"
            >
              <span>{selectedDate}</span>
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {viewState === 'loading' && <LoadingSkeleton rows={4} />}
      {viewState === 'error' && (
        <ErrorStateView message={errorMessage} onRetry={fetchAppointments} />
      )}
      {viewState === 'empty' && (
        <EmptyStateView
          title="No appointments scheduled"
          description="Create your first appointment here or ask FRIDAY in the Command Center to book a slot."
          actionLabel="Schedule Appointment"
          onAction={() => setCreateOpen(true)}
        />
      )}

      {viewState === 'ready' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Calendar View */}
          {displayMode !== 'list' && (
            <section
              className={`${displayMode === 'calendar' ? 'xl:col-span-7' : 'xl:col-span-5'} liquid-glass rounded-2xl p-5 space-y-4`}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {monthLabel}
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous month"
                    onClick={() =>
                      setCalMonth((prev) =>
                        prev.month === 0
                          ? { year: prev.year - 1, month: 11 }
                          : { year: prev.year, month: prev.month - 1 },
                      )
                    }
                    className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next month"
                    onClick={() =>
                      setCalMonth((prev) =>
                        prev.month === 11
                          ? { year: prev.year + 1, month: 0 }
                          : { year: prev.year, month: prev.month + 1 },
                      )
                    }
                    className="p-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="py-1">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: calendarData.firstWeekday }).map(
                  (_, i) => (
                    <div key={`empty-${i}`} />
                  ),
                )}
                {calendarData.days.map((d) => {
                  const count = countByDate.get(d.isoDate) || 0;
                  const active = selectedDate === d.isoDate;
                  return (
                    <button
                      key={d.isoDate}
                      type="button"
                      onClick={() =>
                        setSelectedDate(active ? null : d.isoDate)
                      }
                      className={`h-11 rounded-xl flex flex-col items-center justify-center text-xs transition-colors cursor-pointer border ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300 font-semibold'
                          : 'border-transparent hover:bg-slate-200/60 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span>{d.dayNum}</span>
                      {count > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Appointments List + Detail */}
          <section
            className={`${displayMode === 'list' ? 'xl:col-span-12' : displayMode === 'calendar' ? 'xl:col-span-5' : 'xl:col-span-7'} space-y-4`}
          >
            {filtered.length === 0 ? (
              <EmptyStateView
                title="No matching appointments"
                description="Try clearing your search or date filter."
                actionLabel="Clear Filters"
                onAction={() => {
                  setSelectedDate(null);
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-6 space-y-2.5">
                  {filtered.map((appt) => {
                    const isSelected = selectedAppointment?.id === appt.id;
                    return (
                      <button
                        key={appt.id}
                        type="button"
                        onClick={() => setSelectedId(appt.id)}
                        className={`w-full text-left liquid-glass rounded-2xl p-4 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-cyan-500/50 bg-cyan-500/[0.06]'
                            : 'hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-medium text-sm text-slate-900 dark:text-white truncate">
                            {appt.title}
                          </div>
                          <StatusBadge status={appt.status} />
                        </div>
                        <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          <span className="font-mono-tabular">
                            {appt.appointment_date}
                          </span>
                          <span>·</span>
                          <span className="font-mono-tabular">
                            {appt.start_time} – {appt.end_time}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {selectedAppointment && (
                  <div className="lg:col-span-6 liquid-glass rounded-2xl p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          {selectedAppointment.title}
                        </h3>
                        <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 mt-0.5">
                          Ref: {selectedAppointment.confirmation_id}
                        </p>
                      </div>
                      <StatusBadge status={selectedAppointment.status} />
                    </div>

                    <dl className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">
                          Date
                        </dt>
                        <dd className="font-mono-tabular font-medium mt-0.5">
                          {selectedAppointment.appointment_date}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">
                          Time
                        </dt>
                        <dd className="font-mono-tabular font-medium mt-0.5">
                          {selectedAppointment.start_time} –{' '}
                          {selectedAppointment.end_time}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">
                          Channel
                        </dt>
                        <dd className="font-medium mt-0.5">
                          {selectedAppointment.channel}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">
                          Participant
                        </dt>
                        <dd className="font-medium mt-0.5">
                          {selectedAppointment.client_name || 'Self'}
                        </dd>
                      </div>
                    </dl>

                    {selectedAppointment.description && (
                      <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-100/80 dark:bg-white/[0.03] rounded-xl p-3">
                        {selectedAppointment.description}
                      </div>
                    )}

                    {selectedAppointment.status !== 'cancelled' && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => openReschedule(selectedAppointment)}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium border border-slate-300 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelTarget(selectedAppointment);
                            setCancelReason('');
                            setCancelPin('');
                          }}
                          className="px-3.5 py-2 rounded-xl text-xs font-medium border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Cancel Appointment
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Create Appointment Modal */}
      <AnimatePresence>
        {createOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-appt-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#12161f] border border-slate-200 dark:border-white/10 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3
                  id="create-appt-title"
                  className="font-display text-base font-semibold text-slate-900 dark:text-white"
                >
                  Schedule Appointment
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {formError && (
                <div className="px-3.5 py-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200">
                  {formError}
                </div>
              )}

              <form onSubmit={handleCreateAppointment} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Title
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Quarterly Architecture Review"
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      required
                      value={newStart}
                      onChange={(e) => setNewStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      End Time
                    </label>
                    <input
                      type="time"
                      required
                      value={newEnd}
                      onChange={(e) => setNewEnd(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleCheckAvailability}
                    className="text-xs text-cyan-700 dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    Check slot availability
                  </button>
                  {availableSlots && (
                    <span className="text-[11px] text-slate-500">
                      {availableSlots.length} open slots on {newDate}
                    </span>
                  )}
                </div>

                {availableSlots && availableSlots.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {availableSlots.slice(0, 8).map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setNewStart(slot)}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular border border-slate-200 dark:border-white/10 hover:border-cyan-500 cursor-pointer"
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Channel
                    </label>
                    <select
                      value={newChannel}
                      onChange={(e) =>
                        setNewChannel(e.target.value as AppointmentChannel)
                      }
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                    >
                      <option value="Video Bridge">Video Bridge</option>
                      <option value="Voice Call">Voice Call</option>
                      <option value="In-Person">In-Person</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Participant Name
                    </label>
                    <input
                      type="text"
                      value={newClientName}
                      onChange={(e) => setNewClientName(e.target.value)}
                      placeholder={authUser.name}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Agenda or notes..."
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? 'Scheduling...' : 'Create Appointment'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reschedule Modal */}
      <AnimatePresence>
        {rescheduleTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reschedule-appt-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#12161f] border border-slate-200 dark:border-white/10 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3
                  id="reschedule-appt-title"
                  className="font-display text-base font-semibold"
                >
                  Reschedule: {rescheduleTarget.title}
                </h3>
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleRescheduleSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium mb-1">
                    New Date
                  </label>
                  <input
                    type="date"
                    required
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Start Time
                    </label>
                    <input
                      type="time"
                      required
                      value={rescheduleStart}
                      onChange={(e) => setRescheduleStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      End Time
                    </label>
                    <input
                      type="time"
                      required
                      value={rescheduleEnd}
                      onChange={(e) => setRescheduleEnd(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">
                    Security PIN (optional)
                  </label>
                  <input
                    type="password"
                    value={reschedulePin}
                    onChange={(e) => setReschedulePin(e.target.value)}
                    placeholder="Enter PIN if required"
                    className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRescheduleTarget(null)}
                    className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/10 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-cyan-600 text-white hover:bg-cyan-500 dark:bg-cyan-500 dark:text-slate-950 cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? 'Saving...' : 'Save Schedule'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cancel Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Appointment"
        description={
          cancelTarget
            ? `Are you sure you want to cancel "${cancelTarget.title}" on ${cancelTarget.appointment_date} at ${cancelTarget.start_time}?`
            : ''
        }
        confirmLabel="Cancel Appointment"
        tone="danger"
        busy={submitting}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTarget(null)}
      >
        <div className="space-y-3 pt-1">
          <div>
            <label className="block text-xs font-medium mb-1">
              Reason (optional)
            </label>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Schedule conflict"
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              Security PIN (optional)
            </label>
            <input
              type="password"
              value={cancelPin}
              onChange={(e) => setCancelPin(e.target.value)}
              placeholder="Enter PIN if required"
              className="w-full px-3 py-2 rounded-xl text-sm bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10"
            />
          </div>
        </div>
      </ConfirmDialog>
    </div>
  );
}
