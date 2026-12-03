import type {
  Appointment,
  AppointmentChannel,
  AvailabilityResult,
} from '../../types/friday';
import { apiRequest } from './client';

export interface CreateAppointmentPayload {
  title: string;
  description?: string;
  appointment_date: string;
  start_time: string;
  end_time: string;
  channel?: AppointmentChannel;
  client_name?: string;
  client_contact?: string;
  confirmed?: boolean;
}

export interface RescheduleAppointmentPayload {
  appointment_date: string;
  start_time: string;
  end_time: string;
  pin?: string;
  confirmed?: boolean;
}

export interface CancelAppointmentPayload {
  reason?: string;
  pin?: string;
  confirmed?: boolean;
}

export const appointmentsApi = {
  async list(
    params?: { appointment_date?: string; status?: string },
    signal?: AbortSignal,
  ): Promise<Appointment[]> {
    const qs = new URLSearchParams();
    if (params?.appointment_date) qs.set('appointment_date', params.appointment_date);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<Appointment[]>(`/api/appointments${suffix}`, {
      method: 'GET',
      signal,
    });
  },

  async checkAvailability(
    appointmentDate: string,
    startTime?: string,
    signal?: AbortSignal,
  ): Promise<AvailabilityResult> {
    const qs = new URLSearchParams({ appointment_date: appointmentDate });
    if (startTime) qs.set('start_time', startTime);
    return apiRequest<AvailabilityResult>(
      `/api/appointments/availability?${qs.toString()}`,
      { method: 'GET', signal },
    );
  },

  async create(payload: CreateAppointmentPayload): Promise<Appointment> {
    return apiRequest<Appointment>('/api/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async reschedule(
    appointmentId: string,
    payload: RescheduleAppointmentPayload,
  ): Promise<Appointment> {
    return apiRequest<Appointment>(
      `/api/appointments/${encodeURIComponent(appointmentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  async cancel(
    appointmentId: string,
    payload: CancelAppointmentPayload,
  ): Promise<Appointment> {
    return apiRequest<Appointment>(
      `/api/appointments/${encodeURIComponent(appointmentId)}/cancel`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
};
