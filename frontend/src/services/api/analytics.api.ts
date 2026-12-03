import type {
  AnalyticsCallRow,
  AnalyticsOverview,
  EscalationRecord,
} from '../../types/friday';
import { apiRequest } from './client';

export const analyticsApi = {
  async getOverview(signal?: AbortSignal): Promise<AnalyticsOverview> {
    return apiRequest<AnalyticsOverview>('/api/analytics/overview', {
      method: 'GET',
      signal,
    });
  },

  async getCalls(signal?: AbortSignal): Promise<AnalyticsCallRow[]> {
    const res = await apiRequest<{ calls: AnalyticsCallRow[] }>(
      '/api/analytics/calls',
      { method: 'GET', signal },
    );
    return res.calls;
  },

  async listEscalations(signal?: AbortSignal): Promise<EscalationRecord[]> {
    return apiRequest<EscalationRecord[]>('/api/escalations', {
      method: 'GET',
      signal,
    });
  },

  async createEscalation(payload: {
    session_id: string;
    reason: string;
    conversation_summary: string;
    priority?: 'high' | 'medium' | 'low';
  }): Promise<EscalationRecord> {
    return apiRequest<EscalationRecord>('/api/escalations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async reviewEscalation(escalationId: string): Promise<EscalationRecord> {
    return apiRequest<EscalationRecord>(
      `/api/escalations/${encodeURIComponent(escalationId)}/review`,
      { method: 'POST' },
    );
  },
};
