import type { KnowledgeDocument } from '../../types/friday';
import { apiRequest } from './client';

export interface CreateKnowledgePayload {
  title: string;
  content: string;
  category: string;
  keywords?: string[];
  source?: string;
}

export interface UpdateKnowledgePayload {
  title?: string;
  content?: string;
  category?: string;
  keywords?: string[];
  source?: string;
}

export const knowledgeApi = {
  async list(
    params?: { q?: string; category?: string },
    signal?: AbortSignal,
  ): Promise<KnowledgeDocument[]> {
    const qs = new URLSearchParams();
    if (params?.q?.trim()) qs.set('q', params.q.trim());
    if (params?.category && params.category !== 'All') {
      qs.set('category', params.category);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<KnowledgeDocument[]>(`/api/knowledge${suffix}`, {
      method: 'GET',
      signal,
    });
  },

  async create(payload: CreateKnowledgePayload): Promise<KnowledgeDocument> {
    return apiRequest<KnowledgeDocument>('/api/knowledge', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async update(
    documentId: string,
    payload: UpdateKnowledgePayload,
  ): Promise<KnowledgeDocument> {
    return apiRequest<KnowledgeDocument>(
      `/api/knowledge/${encodeURIComponent(documentId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  async remove(documentId: string): Promise<void> {
    return apiRequest<void>(
      `/api/knowledge/${encodeURIComponent(documentId)}`,
      { method: 'DELETE' },
    );
  },
};
