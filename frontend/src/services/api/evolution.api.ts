import type {
  AgentConfigVersion,
  FailureRecord,
  ImprovementProposal,
} from '../../types/friday';
import { apiRequest } from './client';

export const evolutionApi = {
  async listFailures(signal?: AbortSignal): Promise<FailureRecord[]> {
    const res = await apiRequest<{ failures: FailureRecord[] }>(
      '/api/evolution/failures',
      { method: 'GET', signal },
    );
    return res.failures;
  },

  async listProposals(signal?: AbortSignal): Promise<ImprovementProposal[]> {
    return apiRequest<ImprovementProposal[]>('/api/evolution/proposals', {
      method: 'GET',
      signal,
    });
  },

  async analyzeFailures(): Promise<ImprovementProposal> {
    return apiRequest<ImprovementProposal>('/api/evolution/analyze', {
      method: 'POST',
      timeoutMs: 30000,
    });
  },

  async approveProposal(
    proposalId: string,
    operatorNote = '',
  ): Promise<ImprovementProposal> {
    return apiRequest<ImprovementProposal>(
      `/api/evolution/proposals/${encodeURIComponent(proposalId)}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({ operator_note: operatorNote }),
      },
    );
  },

  async rejectProposal(
    proposalId: string,
    operatorNote = '',
  ): Promise<ImprovementProposal> {
    return apiRequest<ImprovementProposal>(
      `/api/evolution/proposals/${encodeURIComponent(proposalId)}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ operator_note: operatorNote }),
      },
    );
  },

  async listVersions(signal?: AbortSignal): Promise<AgentConfigVersion[]> {
    return apiRequest<AgentConfigVersion[]>('/api/evolution/versions', {
      method: 'GET',
      signal,
    });
  },

  async rollback(version: string): Promise<AgentConfigVersion> {
    return apiRequest<AgentConfigVersion>('/api/evolution/rollback', {
      method: 'POST',
      body: JSON.stringify({ version }),
    });
  },
};
